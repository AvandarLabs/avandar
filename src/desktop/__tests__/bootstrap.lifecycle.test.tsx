/**
 * Behavioral tests for desktop menu localization sync, accessible close
 * confirmation dialogs across all close reasons, CSP nonce parity while open,
 * focus trapping and restoration, drag-region clearance, sequence-gap recovery,
 * and pre-mount About menu event delivery.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activateLocale } from "@/i18n/i18n";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  dispatchDesktopAboutEvent,
  getPendingDesktopAboutCount,
  subscribeDesktopAboutEvents,
} from "../desktopAboutEvents";
import css from "../DesktopStart.module.css";
import { windowMenu } from "../windowMenu";
import {
  expectAccessibleCloseDialog,
  expectDismissedCloseRestoresFocus,
  expectInFlightCloseGuarded,
} from "./bootstrap.closeDialog.fixtures";
import {
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
  READY_HOST_PARTS,
  startUnhandledRejectionCapture,
} from "./bootstrap.fixtures";
import {
  resetBootstrapHarness,
  tearDownBootstrapHarness,
  bootDesktopWithSnapshot,
} from "./bootstrap.harness.fixtures";
import {
  emitCloseEventInAct,
  expectDuplicateAndLateCloseEventsHandled,
  expectGappedLifecycleEventsHeld,
  expectMenuSyncDiagnosticsAndBoundedRetry,
  expectMissedCloseRecoversAfterResnapshot,
  startTransientRootLoadFailure,
} from "./bootstrap.lifecycle.fixtures";
import type {
  CloseReason,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";

const mockHost = vi.hoisted(() => {
  return { invoke: vi.fn(), listen: vi.fn() };
});

vi.mock("@mantine/core/styles.css", () => {
  return {};
});
vi.mock("@/config/Theme/animationPresets.css", () => {
  return {};
});
vi.mock("../desktop.css", () => {
  return {};
});
vi.mock("@tauri-apps/api/core", () => {
  return {
    invoke: (...a: unknown[]) => {
      return mockHost.invoke(...a);
    },
  };
});
vi.mock("@tauri-apps/api/event", () => {
  return {
    listen: (...a: unknown[]) => {
      return mockHost.listen(...a);
    },
  };
});

const hostController = makeMockDesktopHost();

async function _bootDesktop(
  snapshot: HostSnapshot = makeHostSnapshot({ seq: 1 }),
): Promise<void> {
  await bootDesktopWithSnapshot({ hostController, snapshot });
}

beforeEach(() => {
  resetBootstrapHarness({ hostController, mockHost });
});

afterEach(tearDownBootstrapHarness);

describe("desktop lifecycle menus, close confirmation, and About events", () => {
  it("syncs menus once under StrictMode and updates once on Arabic locale switch", async () => {
    await _bootDesktop();
    await waitFor(() => {
      expect(hostController.menuUpdates).toHaveLength(1);
    });
    expect(hostController.menuUpdates[0]).toEqual(windowMenu());

    await act(async () => {
      await activateLocale("ar");
    });
    await waitFor(() => {
      expect(document.documentElement.dir).toBe("rtl");
      expect(hostController.menuUpdates).toHaveLength(2);
    });
    expect(hostController.menuUpdates[1]).toEqual(windowMenu());
    expect(hostController.menuUpdates[1]?.quit).not.toBe(
      hostController.menuUpdates[0]?.quit,
    );
  });

  it.each([
    ["window", "Close window?", "Close window"],
    ["quit", "Quit Avandar?", "Quit Avandar"],
    ["restart", "Restart Avandar?", "Restart Avandar"],
    ["update", "Restart to update Avandar?", "Restart to update"],
  ] as const)(
    "renders %s alertdialog outside inert main without un-nonced styles",
    async (
      reason: CloseReason,
      expectedTitle: string,
      expectedConfirm: string,
    ) => {
      await expectAccessibleCloseDialog({
        hostController,
        reason,
        expectedTitle,
        expectedConfirm,
      });
    },
  );

  it("restores focus and preserves alerts and notes on Stay click and Escape", async () => {
    await expectDismissedCloseRestoresFocus(hostController);
  });

  it("guards in-flight close submission and traps Tab on alertdialog while disabled", async () => {
    await expectInFlightCloseGuarded(hostController);
  });

  it("retains gapped close and About events until resnapshot catches up", async () => {
    await expectGappedLifecycleEventsHeld(hostController);
  });

  it("clears stale close dialogs on close_reply_unknown without unhandled rejections", async () => {
    const capture = startUnhandledRejectionCapture();
    try {
      hostController.setCloseReplyHandler(async () => {
        throw { code: "close_reply_unknown", retryable: false, details: {} };
      });
      await _bootDesktop();
      await emitCloseEventInAct({
        hostController,
        seq: 2,
        id: 9,
        reason: "window",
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

  it("preserves About events arriving before DesktopRoot mounts and before listeners attach", async () => {
    dispatchDesktopAboutEvent();
    expect(getPendingDesktopAboutCount()).toBe(1);
    let received = 0;
    const unsubscribe = subscribeDesktopAboutEvents(() => {
      received += 1;
    });
    expect(received).toBe(1);
    expect(getPendingDesktopAboutCount()).toBe(0);
    unsubscribe();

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
    fireEvent.click(
      within(aboutStatus).getByRole("button", { name: "Dismiss" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });

  it("preserves pre-mount About across a failed DesktopRoot load and handshake retry", async () => {
    const { deferredSnap1, bootPromise } =
      await startTransientRootLoadFailure(hostController);
    hostController.emitHostEvent({
      seq: 2,
      kind: "menu",
      payload: { action: "about" },
    });
    await act(async () => {
      deferredSnap1.resolve(makeHostSnapshot({ seq: 1 }));
      await bootPromise;
    });

    const retryButton = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    fireEvent.click(retryButton);
    await screen.findByRole("main");
    const aboutStatus = await screen.findByRole("status");
    expect(aboutStatus).toHaveTextContent("About Avandar");
    expect(screen.getAllByRole("status")).toHaveLength(1);

    fireEvent.click(
      within(aboutStatus).getByRole("button", { name: "Dismiss" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    await act(async () => {
      hostController.emitHostEvent({
        seq: 4,
        kind: "parts",
        payload: READY_HOST_PARTS,
      });
    });
    await waitFor(() => {
      expect(hostController.snapshotCalls).toBe(3);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("deduplicates repeated close events and ignores late settled close IDs", async () => {
    await expectDuplicateAndLateCloseEventsHandled(hostController);
  });

  it("recovers a missed close prompt after resnapshot in both event arrival orders", async () => {
    await expectMissedCloseRecoversAfterResnapshot(hostController);
  });

  it("records menu diagnostics and retries only retryable menu-sync failures", async () => {
    await expectMenuSyncDiagnosticsAndBoundedRetry(hostController);
  });

  it("bounds close dialog scroll container, wraps actions, and scrolls focused buttons into view in fr and ar", async () => {
    const cssSource = readFileSync(
      resolve(import.meta.dirname, "../DesktopStart.module.css"),
      "utf8",
    );
    const closeDialogMatch = /\.closeDialog\s*\{([^}]*)\}/.exec(cssSource);
    expect(closeDialogMatch).not.toBeNull();
    const closeDialogBlock = closeDialogMatch?.[1] ?? "";
    expect(closeDialogBlock).toContain("max-block-size: 100%");
    expect(closeDialogBlock).toContain("overflow-y: auto");

    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    const scrollCalls: Array<{
      element: Element;
      arg: boolean | ScrollIntoViewOptions | undefined;
    }> = [];
    HTMLElement.prototype.scrollIntoView = function (
      arg?: boolean | ScrollIntoViewOptions,
    ) {
      scrollCalls.push({ element: this, arg });
    };

    try {
      const cases = [
        {
          locale: "fr" as const,
          dir: "ltr",
          stayLabel: "Rester",
          confirmLabel: "Redémarrer pour mettre à jour",
        },
        {
          locale: "ar" as const,
          dir: "rtl",
          stayLabel: "البقاء",
          confirmLabel: "إعادة التشغيل للتحديث",
        },
      ];

      for (const [index, entry] of cases.entries()) {
        scrollCalls.length = 0;
        if (index > 0) {
          await act(async () => {
            stopDesktop();
          });
          resetBootstrapHarness({ hostController, mockHost });
        }

        let rejectNext = true;
        hostController.setCloseReplyHandler(async () => {
          if (rejectNext) {
            rejectNext = false;
            throw { code: "internal_error", retryable: true, details: {} };
          }
        });

        await _bootDesktop();
        await act(async () => {
          await activateLocale(entry.locale);
        });
        expect(document.documentElement.dir).toBe(entry.dir);

        await emitCloseEventInAct({
          hostController,
          seq: 2,
          id: 50 + index,
          reason: "update",
        });

        const dialog = await screen.findByRole("alertdialog");
        const stayButton = within(dialog).getByRole("button", {
          name: entry.stayLabel,
        });
        const confirmButton = within(dialog).getByRole("button", {
          name: entry.confirmLabel,
        });

        expect(stayButton.className).toContain(css.closeDialogAction);
        expect(confirmButton.className).toContain(css.closeDialogAction);
        expect(
          stayButton.querySelector(`.${css.closeDialogActionLabel}`),
        ).not.toBeNull();
        expect(
          confirmButton.querySelector(`.${css.closeDialogActionLabel}`),
        ).not.toBeNull();

        expect(
          scrollCalls.some((call) => {
            return (
              call.element === stayButton &&
              typeof call.arg === "object" &&
              call.arg?.block === "nearest" &&
              call.arg?.inline === "nearest"
            );
          }),
        ).toBe(true);

        // Trigger the reply-error alert inside the dialog.
        fireEvent.click(stayButton);
        await waitFor(() => {
          expect(within(dialog).getByRole("alert")).toBeInTheDocument();
        });

        scrollCalls.length = 0;
        fireEvent.keyDown(window, { key: "Tab" });
        expect(confirmButton).toHaveFocus();
        expect(scrollCalls).toContainEqual({
          element: confirmButton,
          arg: { block: "nearest", inline: "nearest" },
        });

        scrollCalls.length = 0;
        fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
        expect(stayButton).toHaveFocus();
        expect(scrollCalls).toContainEqual({
          element: stayButton,
          arg: { block: "nearest", inline: "nearest" },
        });
      }
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });
});
