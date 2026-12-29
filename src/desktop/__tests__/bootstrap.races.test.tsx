/**
 * Regression tests for desktop retryability races, per-part in-flight retry
 * guards, cross-part and gap-resnapshot retry-state retention, and internal
 * diagnostic escalation and ring-buffer bounds.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  getDesktopDiagnostics,
  recordDesktopPartRetryDiagnostic,
  resetDesktopDiagnostics,
  syncDesktopPartDiagnosticsFromSnapshot,
} from "../desktopDiagnostics";
import {
  READY_HOST_PARTS,
  expectNoVisibleErrorCodes,
  getExpectedFailureCopyForPart,
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeNonRetryablePartError,
  makeRetryablePartError,
  makeSinglePartState,
  resetDesktopDom,
} from "./bootstrap.fixtures";
import type { Part } from "$/platform/ipc/contracts/HostContracts";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});

vi.mock("@mantine/core/styles.css", () => { return {}; });
vi.mock("@/config/Theme/animationPresets.css", () => { return {}; });
vi.mock("../desktop.css", () => { return {}; });
vi.mock("@tauri-apps/api/core", () => {
  return { invoke: (...a: unknown[]) => { return mockHost.invoke(...a); } };
});
vi.mock("@tauri-apps/api/event", () => {
  return { listen: (...a: unknown[]) => { return mockHost.listen(...a); } };
});

const hostController = makeMockDesktopHost();

function _findAlertForPart(part: Part): HTMLElement {
  const title = getExpectedFailureCopyForPart(part);
  const found = screen.getAllByRole("alert").find((el) => {
    return el.textContent?.includes(title);
  });
  if (!found) {
    throw new Error(`Expected alert for part ${part}`);
  }
  return found;
}

beforeAll(async () => {
  await Promise.all([
    import("../DesktopAppFrame"),
    import("../DesktopRoot"),
    import("../DesktopHandshakeRecovery"),
  ]);
}, 15_000);

beforeEach(() => {
  hostController.reset();
  resetDesktopDom();
  resetDesktopDiagnostics();
  mockHost.invoke.mockImplementation((cmd: string, payload?: unknown) => {
    return hostController.invokeMock(cmd, payload);
  });
  mockHost.listen.mockImplementation(
    (channel: string, cb: (event: { payload: unknown }) => void) => {
      return hostController.listenMock(channel, cb);
    },
  );
});

afterEach(async () => {
  await act(async () => { stopDesktop(); });
  await activateLocale("en");
  resetDesktopDom();
});

describe("desktop retryability races and diagnostic integrity", () => {
  it("applies non-retryable rejection even when menu or close arrives mid-retry", async () => {
    const pendingRetry = makeDeferred<undefined>();
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({
        seq: 1,
        parts: makeSinglePartState({
          part: "query",
          state: "failed",
          fallback: "ready",
        }),
        partErrors: { query: makeRetryablePartError() },
      });
    });
    hostController.setRetryHandler(() => {
      return pendingRetry.promise;
    });
    await act(async () => { await startDesktop(); });
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(hostController.retried).toEqual(["query"]); });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "menu",
        payload: { action: "about" },
      });
      hostController.emitHostEvent({
        seq: 3,
        kind: "close",
        payload: { id: 7, reason: "window" },
      });
    });
    await act(async () => {
      pendingRetry.reject({
        code: "part_not_retryable",
        retryable: false,
        details: { is_failed: true },
      });
    });

    await waitFor(() => {
      expect(getDesktopDiagnostics().parts.query).toBe("part_not_retryable");
    });
    const closeDialog = screen.getByRole("alertdialog");
    fireEvent.click(within(closeDialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("retains hidden Retry across cross-part events and unrelated-gap resnapshots", async () => {
    const initialSnap = makeHostSnapshot({
      seq: 1,
      parts: { session: "ready", database: "failed", query: "starting" },
      partErrors: { database: makeRetryablePartError() },
    });
    const gapResnap = makeHostSnapshot({
      seq: 4,
      parts: { session: "ready", database: "failed", query: "ready" },
      partErrors: { database: makeRetryablePartError() },
    });
    let calls = 0;
    hostController.setSnapshotHandler(async () => {
      calls += 1;
      return calls === 1 ? initialSnap : gapResnap;
    });
    hostController.setRetryHandler(async () => {
      throw {
        code: "part_not_retryable",
        retryable: false,
        details: { is_failed: true },
      };
    });
    await act(async () => { await startDesktop(); });
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    });
    expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");

    // Cross-part update leaves database unchanged -> Retry must stay hidden.
    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "parts",
        payload: {
          session: "ready",
          database: "failed",
          query: "ready",
          partErrors: { database: makeRetryablePartError() },
        },
      });
    });
    const dbAfterCrossPart = _findAlertForPart("database");
    expect(within(dbAfterCrossPart).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");

    // Unrelated menu gap resnapshot keeps unchanged database hidden.
    await act(async () => {
      hostController.emitHostEvent({
        seq: 4,
        kind: "menu",
        payload: { action: "about" },
      });
    });
    await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });
    const dbAfterGap = _findAlertForPart("database");
    expect(within(dbAfterGap).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");
  });

  it("ignores rapid double clicks on Retry while a part retry is in flight", async () => {
    const pendingRetry = makeDeferred<undefined>();
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({
        seq: 1,
        parts: makeSinglePartState({
          part: "session",
          state: "failed",
          fallback: "ready",
        }),
        partErrors: { session: makeRetryablePartError() },
      });
    });
    hostController.setRetryHandler(() => {
      return pendingRetry.promise;
    });
    await act(async () => { await startDesktop(); });
    const retryButton = await screen.findByRole("button", { name: "Retry" });
    await act(async () => {
      retryButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      retryButton.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await waitFor(() => { expect(hostController.retried).toEqual(["session"]); });
    await act(async () => {
      pendingRetry.resolve(undefined);
      await pendingRetry.promise;
    });
    expect(hostController.retried).toEqual(["session"]);
  });

  it("records retryable-to-manual escalation and enforces 128-entry diagnostic cap", () => {
    const retryableSnap = makeHostSnapshot({
      seq: 1,
      parts: { ...READY_HOST_PARTS, query: "failed" },
      partErrors: { query: makeRetryablePartError() },
    });
    const manualSnap = makeHostSnapshot({
      seq: 2,
      parts: { ...READY_HOST_PARTS, query: "failed" },
      partErrors: { query: makeNonRetryablePartError() },
    });
    syncDesktopPartDiagnosticsFromSnapshot(retryableSnap);
    recordDesktopPartRetryDiagnostic({
      part: "query",
      code: "part_not_retryable",
      retryable: false,
    });
    // Unchanged snapshot must not duplicate part entry or clobber retry code.
    syncDesktopPartDiagnosticsFromSnapshot(retryableSnap);
    expect(getDesktopDiagnostics().parts.query).toBe("part_not_retryable");
    syncDesktopPartDiagnosticsFromSnapshot(manualSnap);

    const escalated = getDesktopDiagnostics().entries.filter((entry) => {
      return entry.scope === "part" && entry.part === "query";
    });
    expect(escalated).toEqual([
      { scope: "part", part: "query", code: "internal_error", retryable: true },
      { scope: "part", part: "query", code: "internal_error", retryable: false },
    ]);

    resetDesktopDiagnostics();
    Array.from({ length: 135 }).forEach((_, index) => {
      recordDesktopPartRetryDiagnostic({
        part: index % 2 === 0 ? "query" : "database",
        code: index === 134 ? "part_not_retryable" : "retry_failed",
        retryable: index !== 134,
      });
    });
    const snapshot = getDesktopDiagnostics();
    expect(snapshot.entries).toHaveLength(128);
    expect(snapshot.entries[snapshot.entries.length - 1]).toEqual({
      scope: "retry",
      part: "query",
      code: "part_not_retryable",
      retryable: false,
    });
  });

  it("shows follow-up retry-failed copy without visible codes after a transient retry error", async () => {
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({
        seq: 1,
        parts: makeSinglePartState({
          part: "database",
          state: "failed",
          fallback: "ready",
        }),
        partErrors: { database: makeRetryablePartError() },
      });
    });
    hostController.setRetryHandler(async () => {
      throw new Error("MARKER_TRANSIENT_RETRY");
    });
    await act(async () => { await startDesktop(); });
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Local storage still could not open on the last attempt/i,
      );
    });
    expectNoVisibleErrorCodes(screen.getByRole("alert"));
    expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
  });

  it("shows neutral close-reply failure copy and clears it immediately on retry", async () => {
    const secondAttempt = makeDeferred<undefined>();
    let calls = 0;
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS });
    });
    hostController.setCloseReplyHandler(() => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error("MARKER_CLOSE_ERR_42"))
        : secondAttempt.promise;
    });
    await act(async () => { await startDesktop(); });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "close",
        payload: { id: 12, reason: "restart" },
      });
    });
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));

    const inlineAlert = await within(dialog).findByRole("alert");
    expectNoVisibleErrorCodes(inlineAlert);
    expect(inlineAlert.textContent).not.toContain("MARKER_CLOSE_ERR_42");
    expect(inlineAlert).toHaveTextContent(
      /Could not confirm your choice with Avandar Desktop/i,
    );
    expect(JSON.stringify(getDesktopDiagnostics())).not.toContain(
      "MARKER_CLOSE_ERR_42",
    );
    expect(
      getDesktopDiagnostics().entries.some((entry) => {
        return entry.scope === "close" && entry.code === "host_unavailable";
      }),
    ).toBe(true);

    // Retrying Stay clears the previous inline error before settlement.
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(within(dialog).queryByRole("alert")).toBeNull();
    });
    await act(async () => {
      secondAttempt.resolve(undefined);
      await secondAttempt.promise;
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });
});
