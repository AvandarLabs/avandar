/**
 * Behavioral scenario helpers for overlapping per-part retry attribution and
 * post-acknowledgement snapshot barrier tests in `bootstrap.races.test.tsx`.
 */

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect } from "vitest";
import { resetDesktopDiagnostics } from "../desktopDiagnostics";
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
  settleSnapshotInAct,
  startDesktopInAct,
  tearDownBootstrapHarness,
} from "./bootstrap.harness.fixtures";
import type {
  HostSnapshot,
  PartState,
} from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const FAILED_DB_PARTS = { ...READY_HOST_PARTS, database: "failed" } as const;

function _makeRetryableDbSnapshot(seq: number): HostSnapshot {
  return makeHostSnapshot({
    seq,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
}

async function _resetBetweenScenarios(
  hostController: MockDesktopHost,
): Promise<void> {
  await tearDownBootstrapHarness();
  hostController.reset();
  resetDesktopDiagnostics();
}

function _configureOverlappingRetryHandlers(options: {
  hostController: MockDesktopHost;
  initialQueryState: PartState;
  onFollowUpSnapshot: () => Promise<HostSnapshot>;
}): {
  sessionRetry: ReturnType<typeof makeDeferred<undefined>>;
  databaseRetry: ReturnType<typeof makeDeferred<undefined>>;
} {
  const { hostController, initialQueryState, onFollowUpSnapshot } = options;
  const sessionRetry = makeDeferred<undefined>();
  const databaseRetry = makeDeferred<undefined>();
  let snapshotCalls = 0;
  hostController.setSnapshotHandler(() => {
    snapshotCalls += 1;
    if (snapshotCalls === 1) {
      return Promise.resolve(
        makeHostSnapshot({
          seq: 1,
          parts: {
            session: "failed",
            database: "failed",
            query: initialQueryState,
          },
          partErrors: {
            session: makeRetryablePartError(),
            database: makeRetryablePartError(),
          },
        }),
      );
    }
    return onFollowUpSnapshot();
  });
  hostController.setRetryHandler((part) => {
    return part === "session" ? sessionRetry.promise : databaseRetry.promise;
  });
  return { sessionRetry, databaseRetry };
}

async function _runOverlappingRetryPrefix(options: {
  hostController: MockDesktopHost;
  initialQueryState: PartState;
  onFollowUpSnapshot: () => Promise<HostSnapshot>;
}): Promise<void> {
  const { hostController, initialQueryState } = options;
  const { sessionRetry, databaseRetry } =
    _configureOverlappingRetryHandlers(options);
  await startDesktopInAct();
  fireEvent.click(
    within(findAlertForPart("session")).getByRole("button", { name: "Retry" }),
  );
  fireEvent.click(
    within(findAlertForPart("database")).getByRole("button", { name: "Retry" }),
  );
  await waitFor(() => {
    expect(hostController.retried).toEqual(["session", "database"]);
  });

  await emitPartsEventInAct({
    hostController,
    seq: 2,
    parts: { session: "ready", database: "failed", query: initialQueryState },
    partErrors: { database: makeRetryablePartError() },
  });
  await waitFor(() => {
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
  expect(findAlertForPart("database")).not.toHaveTextContent(
    /still could not open/i,
  );

  await act(async () => {
    sessionRetry.resolve(undefined);
    databaseRetry.resolve(undefined);
    await Promise.all([sessionRetry.promise, databaseRetry.promise]);
  });
}

async function _expectOverlapReadyAtSeq3(
  hostController: MockDesktopHost,
): Promise<void> {
  await _runOverlappingRetryPrefix({
    hostController,
    initialQueryState: "ready",
    onFollowUpSnapshot: async () => {
      return makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS });
    },
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["session", "database"]);
  expect(hostController.snapshotCalls).toBe(2);
}

async function _expectOverlapNonRetryableAtSeq3(
  hostController: MockDesktopHost,
): Promise<void> {
  await _runOverlappingRetryPrefix({
    hostController,
    initialQueryState: "ready",
    onFollowUpSnapshot: async () => {
      return makeHostSnapshot({
        seq: 3,
        parts: FAILED_DB_PARTS,
        partErrors: { database: makeNonRetryablePartError() },
      });
    },
  });
  await waitFor(() => {
    expect(
      within(findAlertForPart("database")).queryByRole("button", {
        name: "Retry",
      }),
    ).toBeNull();
  });
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  const alert = findAlertForPart("database");
  expect(alert).toHaveTextContent(getExpectedManualCopyForPart("database"));
  expectNoVisibleErrorCodes(alert);
  expect(hostController.retried).toEqual(["session", "database"]);
  expect(hostController.snapshotCalls).toBe(2);
}

async function _expectOverlapRefreshThrowsAndKeepsCheckStatus(
  hostController: MockDesktopHost,
): Promise<void> {
  let followUpCalls = 0;
  await _runOverlappingRetryPrefix({
    hostController,
    initialQueryState: "starting",
    onFollowUpSnapshot: async () => {
      followUpCalls += 1;
      if (followUpCalls === 1) {
        throw new Error("MARKER_OVERLAP_REFRESH_99");
      }
      return makeHostSnapshot({ seq: 4, parts: READY_HOST_PARTS });
    },
  });

  await screen.findByRole("button", { name: "Check status" });
  expect(screen.getAllByRole("alert")).toHaveLength(1);
  const dbAlert = findAlertForPart("database");
  expect(dbAlert.textContent).not.toContain("MARKER_OVERLAP_REFRESH_99");
  expectNoVisibleErrorCodes(dbAlert);
  expect(within(dbAlert).queryByRole("button", { name: "Retry" })).toBeNull();

  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: FAILED_DB_PARTS,
    partErrors: { database: makeRetryablePartError() },
  });
  const dbAlertAfterQuery = findAlertForPart("database");
  const checkButton = within(dbAlertAfterQuery).getByRole("button", {
    name: "Check status",
  });
  expect(checkButton).toBeVisible();
  expect(
    within(dbAlertAfterQuery).queryByRole("button", { name: "Retry" }),
  ).toBeNull();

  fireEvent.click(checkButton);
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["session", "database"]);
  expect(hostController.snapshotCalls).toBe(3);
}

/**
 * Verifies overlapping retries reconcile a lost part result via post-ack
 * snapshots across ready, manual, and failed-refresh outcomes.
 */
export async function expectOverlappingRetriesReconcileLostResult(
  hostController: MockDesktopHost,
): Promise<void> {
  await _expectOverlapReadyAtSeq3(hostController);
  await _resetBetweenScenarios(hostController);
  await _expectOverlapNonRetryableAtSeq3(hostController);
  await _resetBetweenScenarios(hostController);
  await _expectOverlapRefreshThrowsAndKeepsCheckStatus(hostController);
}

function _configurePreRetryGapHandlers(hostController: MockDesktopHost): {
  preRetryGapSnap: ReturnType<typeof makeDeferred<HostSnapshot>>;
  pendingRetry: ReturnType<typeof makeDeferred<undefined>>;
} {
  const preRetryGapSnap = makeDeferred<HostSnapshot>();
  const pendingRetry = makeDeferred<undefined>();
  let snapshotCalls = 0;
  hostController.setSnapshotHandler(() => {
    snapshotCalls += 1;
    if (snapshotCalls === 1) {
      return Promise.resolve(_makeRetryableDbSnapshot(1));
    }
    if (snapshotCalls === 2) {
      return preRetryGapSnap.promise;
    }
    return Promise.resolve(
      makeHostSnapshot({ seq: 4, parts: READY_HOST_PARTS }),
    );
  });
  hostController.setRetryHandler(() => {
    return pendingRetry.promise;
  });
  return { preRetryGapSnap, pendingRetry };
}

/**
 * Verifies a pre-retry gap snapshot settling stale does not mask a lost retry
 * result, triggering a fresh post-ack snapshot instead.
 */
export async function expectPreRetryGapSnapshotDoesNotMaskLostRetry(
  hostController: MockDesktopHost,
): Promise<void> {
  const { preRetryGapSnap, pendingRetry } =
    _configurePreRetryGapHandlers(hostController);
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
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  expect(hostController.snapshotCalls).toBe(2);

  await settleSnapshotInAct({
    deferred: preRetryGapSnap,
    snapshot: _makeRetryableDbSnapshot(3),
  });

  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.retried).toEqual(["database"]);
  expect(hostController.snapshotCalls).toBe(3);
}

/**
 * Verifies a non-advancing post-ack snapshot keeps Check status until a later
 * advancing snapshot confirms a retryable failure with follow-up copy.
 */
export async function expectStaleThenAdvancingPostAckSnapshot(
  hostController: MockDesktopHost,
): Promise<void> {
  let snapshotCalls = 0;
  hostController.setSnapshotHandler(async () => {
    snapshotCalls += 1;
    if (snapshotCalls <= 2) {
      return _makeRetryableDbSnapshot(1);
    }
    return _makeRetryableDbSnapshot(2);
  });
  await startDesktopInAct();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

  const checkButton = await screen.findByRole("button", {
    name: "Check status",
  });
  const unconfirmedAlert = findAlertForPart("database");
  expect(unconfirmedAlert).toHaveTextContent(
    /could not confirm whether it opened/i,
  );
  expect(
    within(unconfirmedAlert).queryByRole("button", { name: "Retry" }),
  ).toBeNull();
  expectNoVisibleErrorCodes(unconfirmedAlert);

  fireEvent.click(checkButton);
  await waitFor(() => {
    expect(findAlertForPart("database")).toHaveTextContent(
      /Local storage still could not open on the last attempt/i,
    );
  });
  const confirmedAlert = findAlertForPart("database");
  expect(
    within(confirmedAlert).getByRole("button", { name: "Retry" }),
  ).toBeVisible();
  expectNoVisibleErrorCodes(confirmedAlert);
  expect(hostController.retried).toEqual(["database"]);
  expect(hostController.snapshotCalls).toBe(3);
}
