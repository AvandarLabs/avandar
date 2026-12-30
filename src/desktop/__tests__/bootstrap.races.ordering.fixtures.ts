/**
 * Behavioral scenario helpers for pre-retry changed-detail snapshots,
 * healthy-part rejection reconciliation, and overtaken post-ack snapshots in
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
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  READY_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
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
import type {
  HostError,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";
import type { Deferred, MockDesktopHost } from "./bootstrap.fixtures";

const FAILED_DB_PARTS = { ...READY_HOST_PARTS, database: "failed" } as const;
const DB_FAILED_STARTING_QUERY = {
  session: "ready",
  database: "failed",
  query: "starting",
} as const;

function _makeRetryableDbSnapshot(options: {
  seq: number;
  details?: HostError["details"];
}): HostSnapshot {
  const { seq, details } = options;
  return makeHostSnapshot({
    seq,
    parts: FAILED_DB_PARTS,
    partErrors: {
      database: details
        ? { ...makeRetryablePartError(), details }
        : makeRetryablePartError(),
    },
  });
}

async function _startDbFailureWithDeferredGapAndRetry(options: {
  hostController: MockDesktopHost;
  onPostAckSnapshot: (callNumber: number) => Promise<HostSnapshot>;
}): Promise<{
  preRetryGapSnap: Deferred<HostSnapshot>;
  pendingRetry: Deferred<undefined>;
}> {
  const { hostController, onPostAckSnapshot } = options;
  const preRetryGapSnap = makeDeferred<HostSnapshot>();
  const pendingRetry = makeDeferred<undefined>();
  let snapshotCalls = 0;
  hostController.setSnapshotHandler(() => {
    snapshotCalls += 1;
    if (snapshotCalls === 1) {
      return Promise.resolve(_makeRetryableDbSnapshot({ seq: 1 }));
    }
    if (snapshotCalls === 2) {
      return preRetryGapSnap.promise;
    }
    return onPostAckSnapshot(snapshotCalls);
  });
  hostController.setRetryHandler(() => {
    return pendingRetry.promise;
  });

  await startDesktopInAct();
  await emitHostEventInAct({
    hostController,
    event: { seq: 3, kind: "menu", payload: { action: "about" } },
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toEqual(["database"]);
  });
  return { preRetryGapSnap, pendingRetry };
}

/**
 * Verifies a pre-retry snapshot with changed error details cannot confirm a
 * settled retry or clear Check status when the post-ack refresh fails.
 */
export async function expectChangedDetailsPreRetrySnapshotKeepsCheckStatus(
  hostController: MockDesktopHost,
): Promise<void> {
  const { preRetryGapSnap, pendingRetry } =
    await _startDbFailureWithDeferredGapAndRetry({
      hostController,
      onPostAckSnapshot: (callNumber) => {
        if (callNumber === 3) {
          return Promise.reject(new Error("MARKER_POST_ACK_SNAP_FAIL"));
        }
        return Promise.resolve(
          makeHostSnapshot({ seq: 4, parts: READY_HOST_PARTS }),
        );
      },
    });

  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await settleSnapshotInAct({
    deferred: preRetryGapSnap,
    snapshot: _makeRetryableDbSnapshot({ seq: 3, details: { attempt: 1 } }),
  });

  const checkButton = await screen.findByRole("button", {
    name: "Check status",
  });
  const alert = findAlertForPart("database");
  expect(alert).not.toHaveTextContent(/still could not open/i);
  expect(alert.textContent).not.toContain("MARKER_POST_ACK_SNAP_FAIL");
  expectNoVisibleErrorCodes(alert);
  expect(within(alert).queryByRole("button", { name: "Retry" })).toBeNull();

  fireEvent.click(checkButton);
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["database"]);
  expect(hostController.snapshotCalls).toBe(4);
}

/**
 * Verifies a pre-retry snapshot with changed error details resolving mid-retry
 * neither shows follow-up failure copy nor blocks `is_failed: false` refresh.
 */
// oxlint-disable-next-line eslint-js/max-len -- Long scenario helper name
export async function expectChangedDetailsPreRetrySnapshotDoesNotBlockHealthyRejection(
  hostController: MockDesktopHost,
): Promise<void> {
  const { preRetryGapSnap, pendingRetry } =
    await _startDbFailureWithDeferredGapAndRetry({
      hostController,
      onPostAckSnapshot: () => {
        return Promise.resolve(
          makeHostSnapshot({ seq: 4, parts: READY_HOST_PARTS }),
        );
      },
    });

  await settleSnapshotInAct({
    deferred: preRetryGapSnap,
    snapshot: _makeRetryableDbSnapshot({ seq: 3, details: { attempt: 1 } }),
  });
  expect(findAlertForPart("database")).not.toHaveTextContent(
    /still could not open/i,
  );

  await act(async () => {
    pendingRetry.reject({
      code: "part_not_retryable",
      retryable: false,
      details: { is_failed: false },
    });
  });

  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.snapshotCalls).toBe(3);
  expect(hostController.retried).toEqual(["database"]);
}

function _configureOvertakenPostAckHandlers(hostController: MockDesktopHost): {
  sessionRetry: Deferred<undefined>;
  databaseRetry: Deferred<undefined>;
  postAckSnap: Deferred<HostSnapshot>;
} {
  const sessionRetry = makeDeferred<undefined>();
  const databaseRetry = makeDeferred<undefined>();
  const postAckSnap = makeDeferred<HostSnapshot>();
  let snapshotCalls = 0;
  hostController.setSnapshotHandler(() => {
    snapshotCalls += 1;
    if (snapshotCalls === 1) {
      return Promise.resolve(
        makeHostSnapshot({
          seq: 1,
          parts: { session: "failed", database: "failed", query: "starting" },
          partErrors: {
            session: makeRetryablePartError(),
            database: makeRetryablePartError(),
          },
        }),
      );
    }
    return postAckSnap.promise;
  });
  hostController.setRetryHandler((part) => {
    return part === "session" ? sessionRetry.promise : databaseRetry.promise;
  });
  return { sessionRetry, databaseRetry, postAckSnap };
}

async function _startOverlappingRetriesToPostAckSnap(
  hostController: MockDesktopHost,
): Promise<Deferred<HostSnapshot>> {
  const { sessionRetry, databaseRetry, postAckSnap } =
    _configureOvertakenPostAckHandlers(hostController);
  await startDesktopInAct();
  fireEvent.click(
    within(findAlertForPart("session")).getByRole("button", { name: "Retry" }),
  );
  fireEvent.click(
    within(findAlertForPart("database")).getByRole("button", {
      name: "Retry",
    }),
  );
  await waitFor(() => {
    expect(hostController.retried).toEqual(["session", "database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: DB_FAILED_STARTING_QUERY,
    partErrors: { database: makeRetryablePartError() },
  });
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: DB_FAILED_STARTING_QUERY,
    partErrors: { database: makeRetryablePartError() },
  });

  await act(async () => {
    sessionRetry.resolve(undefined);
    databaseRetry.resolve(undefined);
    await Promise.all([sessionRetry.promise, databaseRetry.promise]);
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  return postAckSnap;
}

/**
 * Verifies a post-ack snapshot overtaken by a newer unrelated `parts` event
 * still confirms follow-up failure copy with Retry and no Check status.
 */
export async function expectOvertakenPostAckSnapshotConfirmsFollowUpCopy(
  hostController: MockDesktopHost,
): Promise<void> {
  const postAckSnap =
    await _startOverlappingRetriesToPostAckSnap(hostController);
  await emitPartsEventInAct({
    hostController,
    seq: 4,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  await settleSnapshotInAct({
    deferred: postAckSnap,
    snapshot: makeHostSnapshot({
      seq: 3,
      parts: DB_FAILED_STARTING_QUERY,
      partErrors: { database: makeRetryablePartError() },
    }),
  });

  await waitFor(() => {
    expect(findAlertForPart("database")).toHaveTextContent(
      /still could not open on the last attempt/i,
    );
  });
  const dbAlert = findAlertForPart("database");
  expect(within(dbAlert).getByRole("button", { name: "Retry" })).toBeVisible();
  expect(
    within(dbAlert).queryByRole("button", { name: "Check status" }),
  ).toBeNull();
  expectNoVisibleErrorCodes(dbAlert);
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

/** Verifies a changed pre-retry snapshot cannot hide a rejected retry. */
export async function expectChangedDetailsRetryFailureReconciles(
  hostController: MockDesktopHost,
): Promise<void> {
  const { preRetryGapSnap, pendingRetry } =
    await _startDbFailureWithDeferredGapAndRetry({
      hostController,
      onPostAckSnapshot: () => {
        return Promise.resolve(
          _makeRetryableDbSnapshot({ seq: 4, details: { attempt: 1 } }),
        );
      },
    });
  await settleSnapshotInAct({
    deferred: preRetryGapSnap,
    snapshot: _makeRetryableDbSnapshot({ seq: 3, details: { attempt: 1 } }),
  });
  await act(async () => {
    pendingRetry.reject({ code: "internal_error", retryable: true, details: {} });
  });
  await waitFor(() => {
    expect(findAlertForPart("database")).toHaveTextContent(
      /Local storage still could not open on the last attempt/i,
    );
  });
  expect(hostController.snapshotCalls).toBe(3);
  expectNoVisibleErrorCodes(findAlertForPart("database"));
}

/** Verifies a background error change cannot confirm a missing retry result. */
export async function expectBackgroundChangeRequiresRetrySnapshot(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  let snapshots = 0;
  hostController.setSnapshotHandler(() => {
    snapshots += 1;
    return Promise.resolve(snapshots === 1
      ? _makeRetryableDbSnapshot({ seq: 1 })
      : makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS }));
  });
  hostController.setRetryHandler(() => pendingRetry.promise);
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => { expect(hostController.retried).toEqual(["database"]); });
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: FAILED_DB_PARTS,
    partErrors: { database: { ...makeRetryablePartError(), details: { attempt: 1 } } },
  });
  await act(async () => { pendingRetry.resolve(undefined); await pendingRetry.promise; });
  await waitFor(() => { expect(screen.queryByRole("alert")).not.toBeInTheDocument(); });
  expect(hostController.snapshotCalls).toBe(2);
}

/** Verifies a Starting event before ACK cannot hide a lost terminal event. */
export async function expectStartingBeforeAckReconcilesLostCompletion(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  let snapshots = 0;
  hostController.setSnapshotHandler(() => {
    snapshots += 1;
    return Promise.resolve(snapshots === 1
      ? _makeRetryableDbSnapshot({ seq: 1 })
      : makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS }));
  });
  hostController.setRetryHandler(() => pendingRetry.promise);
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => { expect(hostController.retried).toEqual(["database"]); });
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  expect(hostController.snapshotCalls).toBe(1);
  await act(async () => { pendingRetry.resolve(undefined); await pendingRetry.promise; });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(hostController.retried).toEqual(["database"]);
}

/** Verifies inconclusive Starting status offers bounded, explicit recovery. */
export async function expectStartingBeforeAckKeepsCheckStatus(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  let snapshots = 0;
  hostController.setSnapshotHandler(() => {
    snapshots += 1;
    if (snapshots === 1) {
      return Promise.resolve(_makeRetryableDbSnapshot({ seq: 1 }));
    }
    if (snapshots === 2) {
      return Promise.reject(new Error("PRIVATE_STATUS_FAILURE"));
    }
    return Promise.resolve(makeHostSnapshot({
      seq: snapshots === 3 ? 3 : 4,
      parts: snapshots === 3
        ? { ...READY_HOST_PARTS, database: "starting" }
        : READY_HOST_PARTS,
    }));
  });
  hostController.setRetryHandler(() => pendingRetry.promise);
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => { expect(hostController.retried).toEqual(["database"]); });
  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  await act(async () => { pendingRetry.resolve(undefined); await pendingRetry.promise; });
  const check = await screen.findByRole("button", { name: "Check status" });
  const alert = findAlertForPart("database");
  expect(alert).not.toHaveTextContent("PRIVATE_STATUS_FAILURE");
  expectNoVisibleErrorCodes(alert);
  expect(hostController.snapshotCalls).toBe(2);
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  expect(screen.getByRole("button", { name: "Check status" })).toBeInTheDocument();
  fireEvent.click(check);
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(3); });
  fireEvent.click(await screen.findByRole("button", { name: "Check status" }));
  await waitFor(() => { expect(screen.queryByRole("alert")).not.toBeInTheDocument(); });
  expect(hostController.snapshotCalls).toBe(4);
  expect(hostController.retried).toEqual(["database"]);
}
