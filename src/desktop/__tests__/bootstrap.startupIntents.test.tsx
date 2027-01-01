/**
 * Behavioral tests verifying pre-mount and error-page About and close startup
 * intents survive retryable handshake recovery and clear on non-retryable
 * handshake failure or teardown.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  READY_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
  makeMockDesktopHost,
} from "./bootstrap.fixtures";
import {
  emitHostEventInAct,
  preloadDesktopUi,
  resetBootstrapHarness,
  tearDownBootstrapHarness,
} from "./bootstrap.harness.fixtures";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";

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

function _makeFailOnceDesktopStartLoader(): () => Promise<
  typeof import("../DesktopStart")
> {
  let rootAttempts = 0;
  return () => {
    rootAttempts += 1;
    return rootAttempts === 1
      ? Promise.reject(new Error("transient chunk load"))
      : import("../DesktopStart");
  };
}

beforeAll(preloadDesktopUi, 15_000);

beforeEach(() => {
  resetBootstrapHarness({ hostController, mockHost });
});

afterEach(tearDownBootstrapHarness);

describe("desktop startup About and close intent retention", () => {
  it("preserves a pre-mount close replay across failed DesktopStart load and handshake retry", async () => {
    const deferredSnap1 = makeDeferred<HostSnapshot>();
    let snapCall = 0;
    hostController.setSnapshotHandler(() => {
      snapCall += 1;
      if (snapCall === 1) {
        return deferredSnap1.promise;
      }
      return Promise.resolve(
        makeHostSnapshot({
          seq: snapCall === 2 ? 4 : 6,
          parts: READY_HOST_PARTS,
        }),
      );
    });

    const bootPromise = startDesktop({
      loadDesktopStart: _makeFailOnceDesktopStartLoader(),
    });
    await waitFor(() => {
      expect(hostController.order).toContain("invoke:host_snapshot");
    });

    hostController.emitHostEvent({
      seq: 4,
      kind: "close",
      payload: { id: 19, reason: "quit" },
    });
    await act(async () => {
      deferredSnap1.resolve(
        makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS }),
      );
      await bootPromise;
    });

    const retryButton = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    fireEvent.click(retryButton);
    const dialog = await screen.findByRole("alertdialog");
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(document.querySelector("main")).not.toBeNull();
    expect(dialog).toHaveTextContent("Quit Avandar?");

    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(hostController.closeReplies).toEqual([{ id: 19, allow: false }]);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("main")).toBeInTheDocument();

    await emitHostEventInAct({
      hostController,
      event: { seq: 6, kind: "parts", payload: READY_HOST_PARTS },
    });
    await waitFor(() => {
      expect(hostController.snapshotCalls).toBe(3);
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    await act(async () => {
      stopDesktop();
    });
    await act(async () => {
      await startDesktop();
    });
    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("captures About and close events emitted while the retryable startup error page is shown", async () => {
    let snapCall = 0;
    hostController.setSnapshotHandler(async () => {
      snapCall += 1;
      return makeHostSnapshot({
        seq: snapCall === 1 ? 1 : 3,
        parts: READY_HOST_PARTS,
      });
    });

    await act(async () => {
      await startDesktop({
        loadDesktopStart: _makeFailOnceDesktopStartLoader(),
      });
    });

    const retryButton = await screen.findByRole("button", { name: "Retry" });
    expect(hostController.unlistenCalls).toBe(0);

    await emitHostEventInAct({
      hostController,
      event: { seq: 2, kind: "close", payload: { id: 23, reason: "window" } },
    });
    await emitHostEventInAct({
      hostController,
      event: { seq: 3, kind: "menu", payload: { action: "about" } },
    });

    fireEvent.click(retryButton);
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Close window?");
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
    await waitFor(() => {
      expect(hostController.closeReplies).toEqual([{ id: 23, allow: false }]);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    const aboutStatus = await screen.findByRole("status");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(aboutStatus).toHaveTextContent("About Avandar");
    expect(hostController.unlistenCalls).toBe(0);
  });

  it("unsubscribes and drops startup intents on non-retryable handshake failure", async () => {
    const deferredSnap = makeDeferred<HostSnapshot>();
    hostController.setSnapshotHandler(() => {
      return deferredSnap.promise;
    });

    const bootPromise = startDesktop();
    await waitFor(() => {
      expect(hostController.order).toContain("invoke:host_snapshot");
    });

    hostController.emitHostEvent({
      seq: 2,
      kind: "close",
      payload: { id: 31, reason: "quit" },
    });
    hostController.emitHostEvent({
      seq: 3,
      kind: "menu",
      payload: { action: "about" },
    });

    await act(async () => {
      deferredSnap.reject({
        code: "unauthorized_origin",
        retryable: false,
        details: {},
      });
      await bootPromise;
    });

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(hostController.unlistenCalls).toBe(1);

    hostController.setSnapshotHandler(async () => {
      return makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS });
    });
    await act(async () => {
      await startDesktop();
    });
    expect(await screen.findByRole("main")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
