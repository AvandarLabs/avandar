/**
 * Behavioral scenario helpers for Starting-before-ACK retry races in
 * `bootstrap.races.test.tsx`.
 */

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import { expectNoVisibleErrorCodes } from "./bootstrap.copy.fixtures";
import {
  READY_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
  makeRetryablePartError,
} from "./bootstrap.fixtures";
import {
  emitPartsEventInAct,
  startDesktopInAct,
} from "./bootstrap.harness.fixtures";
import type {
  HostError,
  HostSnapshot,
} from "$/platform/ipc/contracts/HostContracts";
import type { MockDesktopHost } from "./bootstrap.fixtures";

const FAILED_DB_PARTS = { ...READY_HOST_PARTS, database: "failed" } as const;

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

function _installStartingStatusSnapshots(
  hostController: MockDesktopHost,
): void {
  let snapshots = 0;
  hostController.setSnapshotHandler(() => {
    snapshots += 1;
    if (snapshots === 1) {
      return Promise.resolve(_makeRetryableDbSnapshot({ seq: 1 }));
    }
    if (snapshots === 2) {
      return Promise.reject(new Error("PRIVATE_STATUS_FAILURE"));
    }
    return Promise.resolve(
      makeHostSnapshot({
        seq: snapshots === 3 ? 3 : 4,
        parts:
          snapshots === 3
            ? { ...READY_HOST_PARTS, database: "starting" }
            : READY_HOST_PARTS,
      }),
    );
  });
}

async function _recoverStartingStatusWithCheck(
  hostController: MockDesktopHost,
): Promise<void> {
  const check = await screen.findByRole("button", { name: "Check status" });
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Local storage status is unconfirmed");
  expect(alert).not.toHaveTextContent("PRIVATE_STATUS_FAILURE");
  expectNoVisibleErrorCodes(alert);
  expect(hostController.snapshotCalls).toBe(2);
  await emitPartsEventInAct({
    hostController,
    seq: 3,
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  expect(
    screen.getByRole("button", { name: "Check status" }),
  ).toBeInTheDocument();
  fireEvent.click(check);
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(3);
  });
  fireEvent.click(await screen.findByRole("button", { name: "Check status" }));
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  expect(hostController.snapshotCalls).toBe(4);
  expect(hostController.retried).toEqual(["database"]);
}

/** Verifies a background error change cannot confirm a missing retry result. */
export async function expectBackgroundChangeRequiresRetrySnapshot(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  let snapshots = 0;
  hostController.setSnapshotHandler(() => {
    snapshots += 1;
    return Promise.resolve(
      snapshots === 1
        ? _makeRetryableDbSnapshot({ seq: 1 })
        : makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS }),
    );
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
    partErrors: {
      database: { ...makeRetryablePartError(), details: { attempt: 1 } },
    },
  });
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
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
    return Promise.resolve(
      snapshots === 1
        ? _makeRetryableDbSnapshot({ seq: 1 })
        : makeHostSnapshot({ seq: 3, parts: READY_HOST_PARTS }),
    );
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
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  expect(hostController.snapshotCalls).toBe(1);
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(hostController.retried).toEqual(["database"]);
}

/** Verifies inconclusive Starting status offers bounded, explicit recovery. */
export async function expectStartingBeforeAckKeepsCheckStatus(
  hostController: MockDesktopHost,
): Promise<void> {
  const pendingRetry = makeDeferred<undefined>();
  _installStartingStatusSnapshots(hostController);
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
    parts: { ...READY_HOST_PARTS, database: "starting" },
  });
  await act(async () => {
    pendingRetry.resolve(undefined);
    await pendingRetry.promise;
  });
  await _recoverStartingStatusWithCheck(hostController);
}

/** Drives the deferred database retries in the desktop startup race spec. */
export const StartingRetryFixtures = {
  /**
   * Verifies a background error change cannot confirm a missing retry
   * result.
   */
  expectBackgroundChangeRequiresRetrySnapshot,
  /** Verifies a Starting event before ACK cannot hide a lost terminal event. */
  expectStartingBeforeAckReconcilesLostCompletion,
  /**
   * Verifies inconclusive Starting status offers bounded, explicit
   * recovery.
   */
  expectStartingBeforeAckKeepsCheckStatus,
};
