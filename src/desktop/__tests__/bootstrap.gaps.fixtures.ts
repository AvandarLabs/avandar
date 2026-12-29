/**
 * Scenario helpers for `bootstrap.test.tsx` covering host event ordering:
 * pre-snapshot buffering, sequence gaps, and resnapshot retry bounds.
 */

import { act, screen, waitFor } from "@testing-library/react";
import { expect } from "vitest";
import {
  applyHostSnapshot,
  makeReconcilerFromSnapshot,
} from "../hostEventReconciler";
import { getExpectedFailureCopyForPart } from "./bootstrap.copy.fixtures";
import {
  ALL_FAILED_HOST_PARTS,
  makeDeferred,
  makeHostSnapshot,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import type { HostSnapshot } from "$/platform/ipc/contracts/HostContracts";
import type { Deferred } from "./bootstrap.fixtures";
import type { BootstrapScenarioControls } from "./bootstrap.harness.fixtures";

function _makeGapSnapshotHandler(options: {
  initialSeq: number;
  staleSnap: Deferred<HostSnapshot>;
  freshSnap: Deferred<HostSnapshot>;
}): () => Promise<HostSnapshot> {
  const { initialSeq, staleSnap, freshSnap } = options;
  let callCount = 0;
  return () => {
    callCount += 1;
    if (callCount === 1) {
      const init = makeHostSnapshot({
        seq: initialSeq,
        parts: READY_HOST_PARTS,
      });
      return Promise.resolve(init);
    }
    return callCount === 2 ? staleSnap.promise : freshSnap.promise;
  };
}

function _makeTransientResnapshotHandler(options: {
  initialSeq: number;
  firstResnap: Deferred<HostSnapshot>;
  recoveredSeq: number;
}): () => Promise<HostSnapshot> {
  const { initialSeq, firstResnap, recoveredSeq } = options;
  let calls = 0;
  return () => {
    calls += 1;
    if (calls === 1) {
      const init = makeHostSnapshot({
        seq: initialSeq,
        parts: READY_HOST_PARTS,
      });
      return Promise.resolve(init);
    }
    if (calls === 2) {
      return firstResnap.promise;
    }
    const recovered = makeHostSnapshot({
      seq: recoveredSeq,
      parts: READY_HOST_PARTS,
    });
    return Promise.resolve(recovered);
  };
}

function _makePermanentFailureResnapshotHandler(
  initialSeq: number,
): () => Promise<HostSnapshot> {
  let calls = 0;
  return () => {
    calls += 1;
    if (calls === 1) {
      const init = makeHostSnapshot({
        seq: initialSeq,
        parts: READY_HOST_PARTS,
      });
      return Promise.resolve(init);
    }
    return Promise.reject(new Error("permanent_fail"));
  };
}

async function _startAndExpectMain(
  startDesktop: () => Promise<void>,
): Promise<void> {
  await act(async () => {
    await startDesktop();
  });
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
}

async function _expectSingleAlertForQuery(): Promise<void> {
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      getExpectedFailureCopyForPart("query"),
    );
  });
}

/** Verifies pre-snapshot duplicate drop (`seq <= 5`) and replay (`seq = 6`). */
export async function expectPreSnapshotDuplicateAndReplay(
  options: BootstrapScenarioControls,
): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const firstSnap = makeDeferred<HostSnapshot>();
  hostController.setSnapshotHandler(() => {
    return firstSnap.promise;
  });
  const boot = startDesktop();
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(1);
  });
  await emitParts({
    seq: 4,
    parts: { ...READY_HOST_PARTS, session: "failed" },
  });
  await emitParts({ seq: 6, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await act(async () => {
    firstSnap.resolve(makeHostSnapshot({ seq: 5, parts: READY_HOST_PARTS }));
    await boot;
  });
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      getExpectedFailureCopyForPart("query"),
    );
  });
  expect(screen.getAllByRole("alert")).toHaveLength(1);
}

/** Verifies a pre-snapshot gap (`seq = 8` after `seq = 5`) resnapshots. */
export async function expectPreSnapshotGapResnapshot(
  options: BootstrapScenarioControls,
): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const gapInit = makeDeferred<HostSnapshot>();
  const gapFresh = makeDeferred<HostSnapshot>();
  let calls = 0;
  hostController.reset();
  hostController.setSnapshotHandler(() => {
    calls += 1;
    return calls === 1 ? gapInit.promise : gapFresh.promise;
  });
  const boot = startDesktop();
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(1);
  });
  await emitParts({
    seq: 8,
    parts: { ...READY_HOST_PARTS, database: "failed" },
  });
  await act(async () => {
    gapInit.resolve(makeHostSnapshot({ seq: 5, parts: READY_HOST_PARTS }));
    await boot;
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => {
    const recovered = makeHostSnapshot({
      seq: 8,
      parts: { ...READY_HOST_PARTS, query: "failed" },
    });
    gapFresh.resolve(recovered);
    await gapFresh.promise;
  });
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      getExpectedFailureCopyForPart("query"),
    );
  });
}

function _expectOlderSnapshotIgnored(): void {
  const baseSnap = makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS });
  const older = applyHostSnapshot({
    state: makeReconcilerFromSnapshot(baseSnap),
    snapshot: makeHostSnapshot({ seq: 6, parts: ALL_FAILED_HOST_PARTS }),
  });
  expect(older.applied).toBe(false);
  expect(older.state.lastSeq).toBe(10);
}

/** Verifies gap `7 -> 9`, stale `8`, held `10`, fresh `10`, applied `11`. */
export async function expectStaleGapReconciliation(
  options: BootstrapScenarioControls,
): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const staleSnap = makeDeferred<HostSnapshot>();
  const freshSnap = makeDeferred<HostSnapshot>();
  hostController.setSnapshotHandler(
    _makeGapSnapshotHandler({ initialSeq: 7, staleSnap, freshSnap }),
  );
  await _startAndExpectMain(startDesktop);

  await emitParts({ seq: 9, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => {
    staleSnap.resolve(makeHostSnapshot({ seq: 8, parts: READY_HOST_PARTS }));
    await staleSnap.promise;
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(3);
  });
  await emitParts({
    seq: 10,
    parts: { ...READY_HOST_PARTS, database: "failed" },
  });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => {
    freshSnap.resolve(makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS }));
    await freshSnap.promise;
  });
  await emitParts({ seq: 11, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await _expectSingleAlertForQuery();
  _expectOlderSnapshotIgnored();
}

async function _expectBoundedResnapshotRetries(
  options: BootstrapScenarioControls,
): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  hostController.reset();
  hostController.setSnapshotHandler(_makePermanentFailureResnapshotHandler(1));
  await act(async () => {
    await startDesktop();
  });
  await emitParts({ seq: 3, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(5);
  });
  await new Promise((done) => {
    setTimeout(done, 80);
  });
  expect(hostController.snapshotCalls).toBe(5);
}

/** Verifies concurrent gap recovery on transient failure and retry bounds. */
export async function expectConcurrentGapAndRetryBounds(
  options: BootstrapScenarioControls,
): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const firstResnap = makeDeferred<HostSnapshot>();
  const handler = _makeTransientResnapshotHandler({
    initialSeq: 7,
    firstResnap,
    recoveredSeq: 10,
  });
  hostController.setSnapshotHandler(handler);
  await _startAndExpectMain(startDesktop);

  await emitParts({ seq: 9, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(2);
  });
  await emitParts({
    seq: 10,
    parts: { ...READY_HOST_PARTS, database: "failed" },
  });
  await act(async () => {
    firstResnap.reject(new Error("transient_fail"));
  });
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(3);
  });
  await emitParts({ seq: 11, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await _expectSingleAlertForQuery();

  await _expectBoundedResnapshotRetries(options);
}
