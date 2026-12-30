/**
 * Behavioral scenario helpers for retry-outcome reconciliation, lost retry
 * events, `is_failed: false` rejections, and repeated failure copy tests in
 * `bootstrap.races.test.tsx`.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect } from "vitest";
import { getDesktopDiagnostics } from "../desktopDiagnostics";
import {
  expectNoVisibleErrorCodes,
  getExpectedManualCopyForPart,
} from "./bootstrap.copy.fixtures";
import {
  READY_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
  makeNonRetryablePartError,
  makeRetryablePartError,
} from "./bootstrap.fixtures";
import {
  emitHostEventInAct,
  emitPartsEventInAct,
  findAlertForPart,
  makeSingleFailureSnapshot,
  settleSnapshotInAct,
  startDesktopInAct,
} from "./bootstrap.harness.fixtures";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const FAILED_DB_PARTS = { ...READY_HOST_PARTS, database: "failed" } as const;
const STARTING_DB_PARTS = {
  ...READY_HOST_PARTS,
  database: "starting",
} as const;

function _makeRetryableDbSnapshot(seq = 1): HostSnapshot {
  return makeHostSnapshot({
    seq,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
}

async function _expectFollowUpCopyWithRetryButton(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Local storage still could not open on the last attempt/i,
    );
  });
  const alert = screen.getByRole("alert");
  expectNoVisibleErrorCodes(alert);
  expect(within(alert).getByRole("button", { name: "Retry" })).toBeVisible();
}

/** Verifies repeated identical failure after ack shows follow-up copy. */
export async function expectRepeatedFailureAfterAck(
  hostController: MockDesktopHost,
): Promise<void> {
  hostController.setSnapshotHandler(async () => {
    return _makeRetryableDbSnapshot(1);
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toEqual(["database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  await _expectFollowUpCopyWithRetryButton();
}

/** Verifies repeated identical failure arriving before ack skips resnapshot. */
export async function expectRepeatedFailureBeforeAck(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  hostController.setSnapshotHandler(async () => {
    return _makeRetryableDbSnapshot(1);
  });
  hostController.setRetryHandler(() => {
    return pendingRetry.promise;
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toEqual(["database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });

  await _expectFollowUpCopyWithRetryButton();
  expect(hostController.snapshotCalls).toBe(1);
}

/** Verifies starting-then-failed retry transition shows follow-up copy. */
export async function expectStartingThenFailedShowsFollowUpCopy(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  hostController.setSnapshotHandler(async () => {
    return _makeRetryableDbSnapshot(1);
  });
  hostController.setRetryHandler(() => {
    return pendingRetry.promise;
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toEqual(["database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: STARTING_DB_PARTS,
  });
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });

  await _expectFollowUpCopyWithRetryButton();
}

/** Verifies recovery clears retry attempt so a later failure shows first copy. */
export async function expectRecoveryResetsToFirstFailureCopy(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  hostController.setSnapshotHandler(async () => {
    return _makeRetryableDbSnapshot(1);
  });
  hostController.setRetryHandler(() => {
    return pendingRetry.promise;
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toEqual(["database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: READY_HOST_PARTS,
  });
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/Select Retry to try opening it again/i);
  expect(alert).not.toHaveTextContent(/still could not open/i);
}

/** Verifies lost retry event reconciles to ready via follow-up snapshot. */
export async function expectLostRetryEventReconcilesReady(
  hostController: MockDesktopHost,
): Promise<void> {
  let calls = 0;
  hostController.setSnapshotHandler(async () => {
    calls += 1;
    return calls === 1
      ? _makeRetryableDbSnapshot(1)
      : makeHostSnapshot({ seq: 2, parts: READY_HOST_PARTS });
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["database"]);
  expect(hostController.snapshotCalls).toBe(2);
}

/** Verifies lost retry event reconciles to manual copy on non-retryable snap. */
export async function expectLostRetryEventReconcilesNonRetryable(
  hostController: MockDesktopHost,
): Promise<void> {
  let calls = 0;
  hostController.setSnapshotHandler(async () => {
    calls += 1;
    if (calls === 1) {
      return _makeRetryableDbSnapshot(1);
    }
    return makeHostSnapshot({
      seq: 2,
      parts: FAILED_DB_PARTS,
      partErrors: { database: makeNonRetryablePartError() },
    });
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(getExpectedManualCopyForPart("database"));
  expectNoVisibleErrorCodes(alert);
  expect(hostController.retried).toEqual(["database"]);
}

/** Verifies `part_not_retryable` with `is_failed: false` reconciles healthy. */
export async function expectNotRetryableHealthyPartReconciles(
  hostController: MockDesktopHost,
): Promise<void> {
  let calls = 0;
  hostController.setSnapshotHandler(async () => {
    calls += 1;
    return calls === 1
      ? makeSingleFailureSnapshot({
          part: "database",
          error: makeRetryablePartError(),
        })
      : makeHostSnapshot({ seq: 2, parts: READY_HOST_PARTS });
  });
  hostController.setRetryHandler(async () => {
    throw {
      code: "part_not_retryable",
      retryable: false,
      details: { is_failed: false },
    };
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.snapshotCalls).toBe(2);
}

/** Verifies a newer `parts` event wins over a slower stale retry snapshot. */
export async function expectNewerEventBeatsSlowRetrySnapshot(
  hostController: MockDesktopHost,
): Promise<void> {
  const slowSnap = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.setSnapshotHandler(() => {
    calls += 1;
    return calls === 1
      ? Promise.resolve(_makeRetryableDbSnapshot(1))
      : slowSnap.promise;
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });

  await emitHostEventInAct({
    hostController,
    event: { seq: 2, kind: "menu", payload: { action: "about" } },
  });
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: READY_HOST_PARTS,
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  await settleSnapshotInAct({
    deferred: slowSnap,
    snapshot: _makeRetryableDbSnapshot(2),
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
}

/** Verifies failed follow-up snapshot shows Check status and never re-retries. */
export async function expectUnconfirmedRetryUsesCheckStatus(
  hostController: MockDesktopHost,
): Promise<void> {
  let calls = 0;
  hostController.setSnapshotHandler(async () => {
    calls += 1;
    if (calls === 1) {
      return _makeRetryableDbSnapshot(1);
    }
    if (calls === 2) {
      throw new Error("MARKER_UNCONFIRMED_SNAP_42");
    }
    return makeHostSnapshot({ seq: 2, parts: READY_HOST_PARTS });
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

  const checkButton = await screen.findByRole("button", {
    name: "Check status",
  });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(/could not confirm whether it opened/i);
  expect(alert.textContent).not.toContain("MARKER_UNCONFIRMED_SNAP_42");
  expectNoVisibleErrorCodes(alert);
  expect(within(alert).queryByRole("button", { name: "Retry" })).toBeNull();

  fireEvent.click(checkButton);
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["database"]);
  expect(hostController.snapshotCalls).toBe(3);
}

/** Verifies hidden Retry persists across cross-part events and gap resnaps. */
export async function expectHiddenRetryAcrossCrossPartAndGap(
  hostController: MockDesktopHost,
): Promise<void> {
  const initialSnap = makeHostSnapshot({
    seq: 1,
    parts: { session: "ready", database: "failed", query: "starting" },
    partErrors: { database: makeRetryablePartError() },
  });
  const gapResnap = _makeRetryableDbSnapshot(4);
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
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  expect(
    within(findAlertForPart("database")).queryByRole("button", {
      name: "Retry",
    }),
  ).toBeNull();
  expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");

  await emitHostEventInAct({
    hostController,
    event: { seq: 4, kind: "menu", payload: { action: "about" } },
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  expect(
    within(findAlertForPart("database")).queryByRole("button", {
      name: "Retry",
    }),
  ).toBeNull();
  expect(getDesktopDiagnostics().parts.database).toBe("part_not_retryable");
}
