/**
 * Behavioral tests for desktop menu localization sync, accessible close
 * confirmation dialogs across all close reasons, CSP nonce parity while open,
 * drag-region clearance, and pre-mount About menu event delivery.
 */

import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  dispatchDesktopAboutEvent,
  getPendingDesktopAboutCount,
  subscribeDesktopAboutEvents,
} from "../desktopAboutEvents";
import { windowMenu } from "../windowMenu";
import {
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
  makeSinglePartState,
  mountStyleNonceElement,
  resetDesktopDom,
  startUnhandledRejectionCapture,
} from "./bootstrap.fixtures";
import { expectAllRenderedStylesHaveNonce } from "./bootstrap.scenarios.fixtures";
import type {
  CloseReason,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";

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

async function _bootDesktop(
  snapshot: HostSnapshot = makeHostSnapshot({ seq: 1 }),
): Promise<void> {
  hostController.setSnapshotHandler(async () => {
    return snapshot;
  });
  await act(async () => {
    await startDesktop();
  });
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
}

beforeEach(() => {
  hostController.reset();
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
  await act(async () => {
    stopDesktop();
  });
  await activateLocale("en");
  resetDesktopDom();
});

describe("desktop lifecycle menus, close confirmation, and About events", () => {
  it("syncs translated native menus on mount and updates them on Arabic locale switch", async () => {
    await _bootDesktop();
    await waitFor(() => {
      expect(hostController.menuUpdates.length).toBeGreaterThanOrEqual(1);
    });
    expect(hostController.menuUpdates[0]).toEqual(windowMenu());

    await act(async () => {
      await activateLocale("ar");
    });
    await waitFor(() => {
      expect(document.documentElement.dir).toBe("rtl");
      expect(hostController.menuUpdates.at(-1)).toEqual(windowMenu());
    });
    expect(hostController.menuUpdates.at(-1)?.quit).not.toBe(
      hostController.menuUpdates[0]?.quit,
    );
  });

  it.each([
    ["window", "Close window?", "Close window"],
    ["quit", "Quit Avandar?", "Quit Avandar"],
    ["restart", "Restart Avandar?", "Restart Avandar"],
    ["update", "Restart to update Avandar?", "Restart to update"],
  ] as const)(
    "renders accessible alertdialog for %s close request without un-nonced styles",
    async (
      reason: CloseReason,
      expectedTitle: string,
      expectedConfirm: string,
    ) => {
      mountStyleNonceElement("tauri-close-nonce-99");
      await _bootDesktop();

      await act(async () => {
        hostController.emitHostEvent({
          seq: 2,
          kind: "close",
          payload: { id: 17, reason },
        });
      });

      const dialog = await screen.findByRole("alertdialog");
      expect(dialog).toHaveAttribute("aria-modal", "true");
      expect(dialog).toHaveTextContent(expectedTitle);
      const stayButton = within(dialog).getByRole("button", { name: "Stay" });
      const confirmButton = within(dialog).getByRole("button", {
        name: expectedConfirm,
      });
      expect(stayButton).toHaveFocus();
      expectAllRenderedStylesHaveNonce("tauri-close-nonce-99");

      // Mac drag region stays free of controls while dialog is open.
      const dragRegion = document.querySelector("[data-tauri-drag-region]");
      expect(dragRegion).not.toBeNull();
      expect(dragRegion?.querySelector("button, a, input")).toBeNull();

      // Tab wraps focus between Stay and Confirm buttons.
      fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
      expect(confirmButton).toHaveFocus();
      fireEvent.keyDown(dialog, { key: "Tab", shiftKey: false });
      expect(stayButton).toHaveFocus();

      fireEvent.click(confirmButton);
      await waitFor(() => {
        expect(hostController.closeReplies).toEqual([{ id: 17, allow: true }]);
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
    },
  );

  it("cancels close on Stay or Escape while leaving existing alerts and notes untouched", async () => {
    const failedParts = makeSinglePartState({
      part: "database",
      state: "failed",
    });
    await _bootDesktop(makeHostSnapshot({ seq: 1, parts: failedParts }));

    fireEvent.click(
      screen.getByRole("button", { name: "Continue in your browser" }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status")).toBeInTheDocument();
    });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 2,
        kind: "close",
        payload: { id: 5, reason: "quit" },
      });
    });
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(hostController.closeReplies).toEqual([{ id: 5, allow: false }]);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    // Existing UI work state stays completely intact after Stay.
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Local storage could not start",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      /not available in this desktop build yet/i,
    );
  });

  it("clears stale close dialogs on close_reply_unknown without unhandled rejections", async () => {
    const capture = startUnhandledRejectionCapture();
    try {
      hostController.setCloseReplyHandler(async () => {
        throw { code: "close_reply_unknown", retryable: false, details: {} };
      });
      await _bootDesktop();
      await act(async () => {
        hostController.emitHostEvent({
          seq: 2,
          kind: "close",
          payload: { id: 9, reason: "window" },
        });
      });
      const dialog = await screen.findByRole("alertdialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await new Promise((done) => {
        setTimeout(done, 20);
      });
      expect(capture.rejections).toEqual([]);
    } finally {
      capture.stop();
    }
  });

  it("preserves About menu events arriving before DesktopRoot finishes mounting", async () => {
    const deferredSnap = makeDeferred<HostSnapshot>();
    hostController.setSnapshotHandler(() => {
      return deferredSnap.promise;
    });

    const bootPromise = startDesktop();
    await waitFor(() => {
      expect(hostController.order).toContain("invoke:host_snapshot");
    });

    // About event arrives before snapshot resolves and DesktopStart mounts.
    hostController.emitHostEvent({
      seq: 2,
      kind: "menu",
      payload: { action: "about" },
    });

    await act(async () => {
      deferredSnap.resolve(makeHostSnapshot({ seq: 1 }));
      await bootPromise;
    });

    const aboutStatus = await screen.findByRole("status");
    expect(aboutStatus).toHaveTextContent("About Avandar");
    fireEvent.click(within(aboutStatus).getByRole("button", { name: "Dismiss" }));
    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    // Subsequent About events after mount also reach subscribers immediately.
    await act(async () => {
      hostController.emitHostEvent({
        seq: 3,
        kind: "menu",
        payload: { action: "about" },
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent("About Avandar");
  });

  it("buffers About events for a future full-app subscriber before any listener attaches", () => {
    dispatchDesktopAboutEvent();
    expect(getPendingDesktopAboutCount()).toBe(1);

    let received = 0;
    const unsubscribe = subscribeDesktopAboutEvents(() => {
      received += 1;
    });
    expect(received).toBe(1);
    expect(getPendingDesktopAboutCount()).toBe(0);

    dispatchDesktopAboutEvent();
    expect(received).toBe(2);
    unsubscribe();
  });
});
