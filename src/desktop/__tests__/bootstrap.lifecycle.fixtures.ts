/**
 * Interaction steps and scenario helpers for the desktop lifecycle tests in
 * `bootstrap.lifecycle.test.tsx`.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect } from "vitest";
import { startDesktop, stopDesktop } from "../bootstrap";
import {
  getDesktopDiagnostics,
  resetDesktopDiagnostics,
} from "../desktopDiagnostics";
import {
  makeDeferred,
  makeHostSnapshot,
  READY_HOST_PARTS,
  startUnhandledRejectionCapture,
} from "./bootstrap.fixtures";
import {
  bootDesktopWithSnapshot,
  emitHostEventInAct,
  settleSnapshotInAct,
  startDesktopInAct,
} from "./bootstrap.harness.fixtures";
import type {
  CloseReason,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";
import type { Deferred, MockDesktopHost } from "./bootstrap.fixtures";

/** Delivers a host close confirmation request inside `act`. */
export async function emitCloseEventInAct(options: {
  hostController: MockDesktopHost;
  seq: number;
  id: number;
  reason: CloseReason;
}): Promise<void> {
  const { hostController, seq, id, reason } = options;
  await emitHostEventInAct({
    hostController,
    event: { seq, kind: "close", payload: { id, reason } },
  });
}

async function _settleReadySnapshot(options: {
  deferred: Deferred<HostSnapshot>;
  seq: number;
}): Promise<void> {
  await settleSnapshotInAct({
    deferred: options.deferred,
    snapshot: makeHostSnapshot({ seq: options.seq, parts: READY_HOST_PARTS }),
  });
}

async function _expectGappedAboutHeld(options: {
  hostController: MockDesktopHost;
  secondFreshSnap: Deferred<HostSnapshot>;
}): Promise<void> {
  const { hostController, secondFreshSnap } = options;
  // seq 4 missed; seq 5 is About -> held until resnapshot reaches >= 5.
  await act(async () => {
    hostController.emitHostEvent({
      seq: 5,
      kind: "menu",
      payload: { action: "about" },
    });
  });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: secondFreshSnap, seq: 5 });
  expect(await screen.findByRole("status")).toHaveTextContent("About Avandar");
}

/** Verifies gapped close and About events wait for a caught-up snapshot. */
export async function expectGappedLifecycleEventsHeld(
  hostController: MockDesktopHost,
): Promise<void> {
  const staleSnap = makeDeferred<HostSnapshot>();
  const freshSnap = makeDeferred<HostSnapshot>();
  const secondFreshSnap = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.setSnapshotHandler(() => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
      );
    }
    if (calls === 2) {
      return staleSnap.promise;
    }
    return calls === 3 ? freshSnap.promise : secondFreshSnap.promise;
  });
  await startDesktopInAct();
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  // seq 2 missed; seq 3 is close -> held until resnapshot reaches >= 3.
  await emitCloseEventInAct({ hostController, seq: 3, id: 44, reason: "quit" });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: staleSnap, seq: 2 });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await _settleReadySnapshot({ deferred: freshSnap, seq: 3 });
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 44, allow: false }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  await _expectGappedAboutHeld({ hostController, secondFreshSnap });
}

async function _expectDuplicatePreservesErrorAndInFlight(options: {
  hostController: MockDesktopHost;
  dialog: HTMLElement;
  stayButton: HTMLElement;
  quitButton: HTMLElement;
}): Promise<void> {
  const { hostController, dialog, stayButton, quitButton } = options;
  // Fail first Stay to surface inline error, then emit duplicate close(17).
  fireEvent.click(stayButton);
  expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  await emitCloseEventInAct({ hostController, seq: 3, id: 17, reason: "quit" });
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  expect(within(dialog).getByRole("alert")).toBeInTheDocument();

  // Start second Stay (in-flight), then emit duplicate close(17).
  fireEvent.click(stayButton);
  await waitFor(() => {
    expect(stayButton).toBeDisabled();
    expect(quitButton).toBeDisabled();
  });
  await emitCloseEventInAct({ hostController, seq: 4, id: 17, reason: "quit" });
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  expect(stayButton).toBeDisabled();
  expect(quitButton).toBeDisabled();
}

/**
 * Verifies duplicate close events keep one dialog, preserve error and
 * in-flight state, and late duplicates after Stay never reopen it.
 */
export async function expectDuplicateAndLateCloseEventsHandled(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingReply = makeDeferred<undefined>();
  let replyAttempts = 0;
  hostController.setCloseReplyHandler(() => {
    replyAttempts += 1;
    return replyAttempts === 1
      ? Promise.reject(new Error("MARKER_TRANSIENT_CLOSE_ERR"))
      : pendingReply.promise;
  });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await emitCloseEventInAct({ hostController, seq: 2, id: 17, reason: "quit" });

  const dialog = await screen.findByRole("alertdialog");
  await _expectDuplicatePreservesErrorAndInFlight({
    hostController,
    dialog,
    stayButton: within(dialog).getByRole("button", { name: "Stay" }),
    quitButton: within(dialog).getByRole("button", { name: "Quit Avandar" }),
  });

  await act(async () => {
    pendingReply.resolve(undefined);
    await pendingReply.promise;
  });
  await waitFor(() => {
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
  await emitCloseEventInAct({ hostController, seq: 5, id: 17, reason: "quit" });
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  await emitCloseEventInAct({
    hostController,
    seq: 6,
    id: 18,
    reason: "window",
  });
  expect(await screen.findByRole("alertdialog")).toHaveTextContent(
    "Close window?",
  );
}

async function _expectMissedCloseNormalOrder(
  hostController: MockDesktopHost,
): Promise<void> {
  let calls = 0;
  hostController.setSnapshotHandler(async () => {
    calls += 1;
    return makeHostSnapshot({
      seq: calls === 1 ? 1 : 3,
      parts: READY_HOST_PARTS,
    });
  });
  await startDesktopInAct();
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  // Missed close at seq 2; About at seq 3 triggers resnapshot(3) then close(4).
  await emitHostEventInAct({
    hostController,
    event: { seq: 3, kind: "menu", payload: { action: "about" } },
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  await emitCloseEventInAct({ hostController, seq: 4, id: 1, reason: "quit" });

  const dialog = await screen.findByRole("alertdialog");
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 1, allow: false }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
}

async function _expectMissedCloseEventBeforeSnapshotOrder(
  hostController: MockDesktopHost,
): Promise<void> {
  const snap2 = makeDeferred<HostSnapshot>();
  const snap3 = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.setSnapshotHandler(() => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
      );
    }
    return calls === 2 ? snap2.promise : snap3.promise;
  });
  await startDesktopInAct();
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  await emitHostEventInAct({
    hostController,
    event: { seq: 3, kind: "menu", payload: { action: "about" } },
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });

  // Re-emitted close(4) arrives before snap2(3) resolves, then snap3(4)
  // settles.
  await emitCloseEventInAct({ hostController, seq: 4, id: 1, reason: "quit" });
  await _settleReadySnapshot({ deferred: snap2, seq: 3 });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(3);
  });
  await _settleReadySnapshot({ deferred: snap3, seq: 4 });

  const dialog = await screen.findByRole("alertdialog");
  expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Stay" }));
  await waitFor(() => {
    expect(hostController.closeReplies).toEqual([{ id: 1, allow: false }]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
  expect(hostController.snapshotCalls).toBe(3);
}

/**
 * Verifies a missed close before an About event recovers after resnapshot in
 * both normal order and event-arriving-before-snapshot-resolves order.
 */
export async function expectMissedCloseRecoversAfterResnapshot(
  hostController: MockDesktopHost,
): Promise<void> {
  await _expectMissedCloseNormalOrder(hostController);
  await act(async () => {
    stopDesktop();
  });
  hostController.reset();
  await _expectMissedCloseEventBeforeSnapshotOrder(hostController);
}

async function _expectRetryableMenuSyncRecovers(
  hostController: MockDesktopHost,
): Promise<void> {
  resetDesktopDiagnostics();
  let attempts = 0;
  hostController.setMenuHandler(async () => {
    attempts += 1;
    if (attempts === 1) {
      throw { code: "internal_error", retryable: true, details: {} };
    }
    return undefined;
  });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await waitFor(() => {
    expect(hostController.menuUpdates).toHaveLength(2);
  });
  expect(getDesktopDiagnostics().entries).toContainEqual({
    scope: "menu",
    code: "internal_error",
    retryable: true,
  });
}

async function _expectNonRetryableMenuSyncStops(
  hostController: MockDesktopHost,
): Promise<void> {
  resetDesktopDiagnostics();
  hostController.setMenuHandler(async () => {
    throw { code: "invalid_payload", retryable: false, details: {} };
  });
  await bootDesktopWithSnapshot({
    hostController,
    snapshot: makeHostSnapshot({ seq: 1, parts: READY_HOST_PARTS }),
  });
  await waitFor(() => {
    expect(getDesktopDiagnostics().entries).toContainEqual({
      scope: "menu",
      code: "invalid_payload",
      retryable: false,
    });
  });
  await new Promise((done) => {
    setTimeout(done, 80);
  });
  expect(hostController.menuUpdates).toHaveLength(1);
}

/**
 * Verifies `useMenuSync` records a `"menu"` diagnostic and retries retryable
 * rejections automatically while stopping after one non-retryable rejection.
 */
export async function expectMenuSyncDiagnosticsAndBoundedRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  const capture = startUnhandledRejectionCapture();
  try {
    await _expectRetryableMenuSyncRecovers(hostController);
    await act(async () => {
      stopDesktop();
    });
    hostController.reset();
    await _expectNonRetryableMenuSyncStops(hostController);
    expect(capture.rejections).toEqual([]);
  } finally {
    capture.stop();
  }
}

/** Starts desktop boot with one transient `DesktopRoot` load failure. */
export async function startTransientRootLoadFailure(
  hostController: MockDesktopHost,
): Promise<{
  deferredSnap1: Deferred<HostSnapshot>;
  bootPromise: Promise<void>;
}> {
  const deferredSnap1 = makeDeferred<HostSnapshot>();
  let snapCall = 0;
  hostController.setSnapshotHandler(() => {
    snapCall += 1;
    return snapCall === 1
      ? deferredSnap1.promise
      : Promise.resolve(makeHostSnapshot({ seq: snapCall === 2 ? 2 : 4 }));
  });
  let rootAttempts = 0;
  const bootPromise = startDesktop({
    loadDesktopRoot: () => {
      rootAttempts += 1;
      return rootAttempts === 1
        ? Promise.reject(new Error("transient chunk load"))
        : import("../DesktopRoot");
    },
  });
  await waitFor(() => {
    expect(hostController.order).toContain("invoke:host_snapshot");
  });
  return { deferredSnap1, bootPromise };
}
