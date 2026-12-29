/**
 * Behavioral tests verifying typed failure-message recovery: retryable vs
 * manual-only per-part alerts, bare failed state refusing retry, handshake
 * retryability, resnapshot preservation of partErrors, close reply failure
 * messages, and zero visible diagnostic codes in alerts.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import { getDesktopDiagnostics } from "../desktopDiagnostics";
import {
  ALL_FAILED_HOST_PARTS,
  READY_HOST_PARTS,
  expectNoVisibleErrorCodes,
  getExpectedFailureCopyForPart,
  getExpectedManualCopyForPart,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeNonRetryablePartError,
  makeRetryablePartError,
  makeSinglePartState,
  makeZeroWebServiceCounters,
  resetDesktopDom,
} from "./bootstrap.fixtures";
import type { WebServiceCounters } from "./bootstrap.fixtures";
import type { HostSnapshot, Part } from "$/platform/ipc/contracts/HostContracts";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});
const webCounts: WebServiceCounters = vi.hoisted(() => {
  return {
    mainImports: 0,
    serviceWorkerCalls: 0,
    webAuthCalls: 0,
    dexieCalls: 0,
    persistedCacheCalls: 0,
  };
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
vi.mock("@/main", () => { webCounts.mainImports += 1; return {}; });
vi.mock("@/lib/offline/registerOfflineServiceWorker/registerOfflineServiceWorker", () => {
  const registerOfflineServiceWorker = () => {
    webCounts.serviceWorkerCalls += 1;
  };
  return { registerOfflineServiceWorker };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  const registerSessionExpiredHandler = () => { webCounts.webAuthCalls += 1; };
  return { AuthClient: { registerSessionExpiredHandler } };
});
vi.mock("@/db/dexie/AvaDexie", () => {
  return { AvaDexie: { syncDBVersion: () => { webCounts.dexieCalls += 1; } } };
});
vi.mock("@/components/providers/AvandarQueryClientProvider/AvandarQueryClientProvider", () => {
  const AvandarQueryClientProvider = () => {
    webCounts.persistedCacheCalls += 1;
    return null;
  };
  return { AvandarQueryClientProvider };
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
  Object.assign(webCounts, makeZeroWebServiceCounters());
  resetDesktopDom();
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

describe("desktop typed-error failure messages and recovery", () => {
  it.each(["session", "database", "query"] as const)(
    "offers Retry with no visible code for temporary %s failure",
    async (part: Part) => {
      const snap = makeHostSnapshot({
        seq: 1,
        parts: makeSinglePartState({ part, state: "failed", fallback: "ready" }),
        partErrors: { [part]: makeRetryablePartError() },
      });
      hostController.setSnapshotHandler(async () => { return snap; });
      await act(async () => { await startDesktop(); });
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(getExpectedFailureCopyForPart(part));
      expectNoVisibleErrorCodes(alert);
      expect(getDesktopDiagnostics().parts[part]).toBe("internal_error");
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => { expect(hostController.retried).toEqual([part]); });
      expect(webCounts).toEqual(makeZeroWebServiceCounters());
    },
  );

  it.each(["session", "database", "query"] as const)(
    "shows manual steps without Retry for non-retryable %s failure",
    async (part: Part) => {
      const snap = makeHostSnapshot({
        seq: 1,
        parts: makeSinglePartState({ part, state: "failed", fallback: "ready" }),
        partErrors: { [part]: makeNonRetryablePartError() },
      });
      hostController.setSnapshotHandler(async () => { return snap; });
      await act(async () => { await startDesktop(); });
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(getExpectedFailureCopyForPart(part));
      expect(alert).toHaveTextContent(getExpectedManualCopyForPart(part));
      expectNoVisibleErrorCodes(alert);
      expect(getDesktopDiagnostics().parts[part]).toBe("internal_error");
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
      expect(hostController.retried).toEqual([]);
      expect(webCounts).toEqual(makeZeroWebServiceCounters());
    },
  );

  it("never offers Retry for a bare failed part with no partErrors entry", async () => {
    const snap = makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({
        part: "database",
        state: "failed",
        fallback: "ready",
      }),
    });
    hostController.setSnapshotHandler(async () => { return snap; });
    await act(async () => { await startDesktop(); });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(getExpectedManualCopyForPart("database"));
    expectNoVisibleErrorCodes(alert);
    expect(getDesktopDiagnostics().parts.database).toBe(
      "desktop_database_failed",
    );
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(hostController.retried).toEqual([]);
    expect(webCounts).toEqual(makeZeroWebServiceCounters());
  });

  it("preserves retryable, non-retryable, and bare partErrors across resnapshot", async () => {
    let calls = 0;
    const resnapshot: HostSnapshot = makeHostSnapshot({
      seq: 3,
      parts: ALL_FAILED_HOST_PARTS,
      partErrors: {
        session: makeRetryablePartError(),
        database: makeNonRetryablePartError(),
      },
    });
    hostController.setSnapshotHandler(async () => {
      calls += 1;
      return calls === 1
        ? makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS })
        : resnapshot;
    });
    await act(async () => { await startDesktop(); });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 3,
        kind: "parts",
        payload: { ...READY_HOST_PARTS, query: "failed" },
      });
    });

    await waitFor(() => { expect(screen.getAllByRole("alert")).toHaveLength(3); });
    const sessionAlert = _findAlertForPart("session");
    const dbAlert = _findAlertForPart("database");
    const queryAlert = _findAlertForPart("query");
    [sessionAlert, dbAlert, queryAlert].forEach(expectNoVisibleErrorCodes);

    expect(
      within(sessionAlert).getByRole("button", { name: "Retry" }),
    ).toBeVisible();
    expect(within(dbAlert).queryByRole("button", { name: "Retry" })).toBeNull();
    expect(
      within(queryAlert).queryByRole("button", { name: "Retry" }),
    ).toBeNull();

    fireEvent.click(within(sessionAlert).getByRole("button", { name: "Retry" }));
    await waitFor(() => { expect(hostController.retried).toEqual(["session"]); });
  });

  it("removes Retry immediately when a parts event switches a part to non-retryable", async () => {
    const initial = makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({
        part: "query",
        state: "failed",
        fallback: "ready",
      }),
      partErrors: { query: makeRetryablePartError() },
    });
    hostController.setSnapshotHandler(async () => { return initial; });
    await act(async () => { await startDesktop(); });
    expect(
      await screen.findByRole("button", { name: "Retry" }),
    ).toBeInTheDocument();

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "parts",
        payload: {
          ...makeSinglePartState({
            part: "query",
            state: "failed",
            fallback: "ready",
          }),
          partErrors: { query: makeNonRetryablePartError() },
        },
      });
    });

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(getExpectedManualCopyForPart("query"));
    expectNoVisibleErrorCodes(alert);
  });

  it("hides Retry on non-retryable handshake errors and records internal codes", async () => {
    hostController.setSnapshotHandler(async () => {
      return { seq: -1, platform: "web", secret: "MARKER_BAD_SNAP_77" };
    });
    await act(async () => { await startDesktop(); });
    const invalidAlert = await screen.findByRole("alert");
    expectNoVisibleErrorCodes(invalidAlert);
    expect(invalidAlert.textContent).not.toContain("MARKER_BAD_SNAP_77");
    expect(invalidAlert).toHaveTextContent(/Restart Avandar/i);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(getDesktopDiagnostics().handshake).toEqual({
      code: "invalid_snapshot",
      retryable: false,
    });

    hostController.setSnapshotHandler(async () => {
      throw { code: "unauthorized_origin", retryable: false, details: {} };
    });
    await act(async () => { await startDesktop(); });
    const authAlert = await screen.findByRole("alert");
    expectNoVisibleErrorCodes(authAlert);
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(getDesktopDiagnostics().handshake).toEqual({
      code: "unauthorized_origin",
      retryable: false,
    });
  });

  it("offers Retry on temporary and retryable HostError handshake failures without codes", async () => {
    let attempt = 0;
    hostController.setSnapshotHandler(async () => {
      attempt += 1;
      if (attempt === 1) {
        throw { code: "internal_error", retryable: true, details: {} };
      }
      if (attempt === 2) {
        throw new TypeError("MARKER_TYPE_ERR_88");
      }
      return makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS });
    });
    await act(async () => { await startDesktop(); });
    const firstAlert = await screen.findByRole("alert");
    expectNoVisibleErrorCodes(firstAlert);
    expect(getDesktopDiagnostics().handshake).toEqual({
      code: "internal_error",
      retryable: true,
    });
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(getDesktopDiagnostics().handshake).toEqual({
        code: "host_unavailable",
        retryable: true,
      });
    });
    expectNoVisibleErrorCodes(screen.getByRole("alert"));
    expect(document.body.textContent).not.toContain("MARKER_TYPE_ERR_88");
    expect(JSON.stringify(getDesktopDiagnostics())).not.toContain(
      "MARKER_TYPE_ERR_88",
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(getDesktopDiagnostics().handshake).toBeUndefined();
  });

  it("shows a plain-language close reply failure without leaking raw errors or codes", async () => {
    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS });
    });
    hostController.setCloseReplyHandler(async () => {
      throw new Error("MARKER_CLOSE_ERR_42");
    });
    await act(async () => { await startDesktop(); });
    await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "close",
        payload: { id: 12, reason: "quit" },
      });
    });
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));

    const inlineAlert = await within(dialog).findByRole("alert");
    expectNoVisibleErrorCodes(inlineAlert);
    expect(inlineAlert.textContent).not.toContain("MARKER_CLOSE_ERR_42");
    expect(inlineAlert).toHaveTextContent(/Could not send your choice/i);
    expect(JSON.stringify(getDesktopDiagnostics())).not.toContain(
      "MARKER_CLOSE_ERR_42",
    );
    expect(
      getDesktopDiagnostics().entries.some((entry) => {
        return entry.scope === "close" && entry.code === "host_unavailable";
      }),
    ).toBe(true);
  });

  it("renders translated manual alerts across non-English locales without visible codes", async () => {
    const snap = makeHostSnapshot({
      seq: 1,
      parts: makeSinglePartState({
        part: "database",
        state: "failed",
        fallback: "ready",
      }),
      partErrors: { database: makeNonRetryablePartError() },
    });
    hostController.setSnapshotHandler(async () => {
      return snap;
    });
    await act(async () => {
      await startDesktop();
    });
    await act(async () => {
      await activateLocale("es");
    });
    const spanishAlert = await screen.findByRole("alert");
    expect(spanishAlert).toHaveTextContent(
      "No se pudo abrir el almacenamiento local",
    );
    expectNoVisibleErrorCodes(spanishAlert);
    expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  });
});
