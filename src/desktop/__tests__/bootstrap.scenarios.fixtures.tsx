/**
 * Reusable scenario helpers for `bootstrap.test.tsx` covering pre-snapshot
 * event buffering, rejecting component retry props, and rendered style nonces.
 */

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import { DesktopAppFrame } from "../DesktopAppFrame";
import { DesktopHandshakeRecovery } from "../DesktopHandshakeRecovery";
import { DesktopStart } from "../DesktopStart";
import {
  ALL_FAILED_HOST_PARTS,
  expectNoVisibleErrorCodes,
  getExpectedFailureCopyForPart,
  makeDeferred,
  makeHostSnapshot,
  makeRetryablePartError,
  makeSinglePartState,
  READY_HOST_PARTS,
} from "./bootstrap.fixtures";
import { getDesktopDiagnostics } from "../desktopDiagnostics";
import {
  applyHostSnapshot,
  makeReconcilerFromSnapshot,
} from "../hostEventReconciler";
import type { Deferred, MockDesktopHost } from "./bootstrap.fixtures";
import type {
  HostPartErrors,
  HostParts,
  HostSnapshot,
  Part,
} from "$/platform/ipc/contracts/HostContracts";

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

/** Exercises rejecting `retry` and `onRetry` props on desktop UI components. */
export async function triggerRejectingComponentRetries(): Promise<void> {
  const failingRetry = vi.fn(() => {
    return Promise.reject(new Error("prop_reject"));
  });
  const failedSnap = makeHostSnapshot({
    parts: makeSinglePartState({ part: "query", state: "failed" }),
    partErrors: { query: makeRetryablePartError() },
  });

  const startView = render(
    <DesktopAppFrame>
      <DesktopStart snapshot={failedSnap} retry={failingRetry} />
    </DesktopAppFrame>,
  );
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  startView.unmount();

  const recoveryView = render(
    <DesktopAppFrame>
      <DesktopHandshakeRecovery
        failureReason="temporary"
        canRetry
        onRetry={failingRetry}
      />
    </DesktopAppFrame>,
  );
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  recoveryView.unmount();
}

/** Verifies pre-snapshot duplicate drop (`seq <= 5`) and replay (`seq = 6`). */
export async function expectPreSnapshotDuplicateAndReplay(options: {
  hostController: MockDesktopHost;
  startDesktop: () => Promise<void>;
  emitParts: (params: { seq: number; parts: HostParts }) => Promise<void>;
}): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const firstSnap = makeDeferred<HostSnapshot>();
  hostController.setSnapshotHandler(() => {
    return firstSnap.promise;
  });
  const boot = startDesktop();
  await waitFor(() => {
    expect(hostController.snapshotCalls).toBe(1);
  });
  await emitParts({ seq: 4, parts: { ...READY_HOST_PARTS, session: "failed" } });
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
export async function expectPreSnapshotGapResnapshot(options: {
  hostController: MockDesktopHost;
  startDesktop: () => Promise<void>;
  emitParts: (params: { seq: number; parts: HostParts }) => Promise<void>;
}): Promise<void> {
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

/** Asserts every rendered `<style>` beyond the placeholder carries `nonce`. */
export function expectAllRenderedStylesHaveNonce(expectedNonce: string): void {
  const renderedStyles = Array.from(document.querySelectorAll("style")).filter(
    (styleElement) => {
      return !styleElement.hasAttribute("data-ava-style-nonce");
    },
  );
  const hasMantineStyle = renderedStyles.some((styleElement) => {
    return styleElement.hasAttribute("data-mantine-styles");
  });
  expect(hasMantineStyle).toBe(true);
  renderedStyles.forEach((styleElement) => {
    expect(styleElement.getAttribute("nonce")).toBe(expectedNonce);
  });
}

/** Verifies gap `7 -> 9`, stale `8`, held `10`, fresh `10`, applied `11`. */
export async function expectStaleGapReconciliation(options: {
  hostController: MockDesktopHost;
  startDesktop: () => Promise<void>;
  emitParts: (params: { seq: number; parts: HostParts }) => Promise<void>;
}): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const staleSnap = makeDeferred<HostSnapshot>();
  const freshSnap = makeDeferred<HostSnapshot>();
  hostController.setSnapshotHandler(
    _makeGapSnapshotHandler({ initialSeq: 7, staleSnap, freshSnap }),
  );
  await act(async () => { await startDesktop(); });
  await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

  await emitParts({ seq: 9, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => {
    staleSnap.resolve(makeHostSnapshot({ seq: 8, parts: READY_HOST_PARTS }));
    await staleSnap.promise;
  });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(3); });
  await emitParts({ seq: 10, parts: { ...READY_HOST_PARTS, database: "failed" } });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await act(async () => {
    freshSnap.resolve(makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS }));
    await freshSnap.promise;
  });
  await emitParts({ seq: 11, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      getExpectedFailureCopyForPart("query"),
    );
  });
  const baseSnap = makeHostSnapshot({ seq: 10, parts: READY_HOST_PARTS });
  const older = applyHostSnapshot({
    state: makeReconcilerFromSnapshot(baseSnap),
    snapshot: makeHostSnapshot({ seq: 6, parts: ALL_FAILED_HOST_PARTS }),
  });
  expect(older.applied).toBe(false);
  expect(older.state.lastSeq).toBe(10);
}

/** Verifies concurrent gap recovery on transient failure and retry bounds. */
export async function expectConcurrentGapAndRetryBounds(options: {
  hostController: MockDesktopHost;
  startDesktop: () => Promise<void>;
  emitParts: (params: { seq: number; parts: HostParts }) => Promise<void>;
}): Promise<void> {
  const { hostController, startDesktop, emitParts } = options;
  const firstResnap = makeDeferred<HostSnapshot>();
  const handler = _makeTransientResnapshotHandler({
    initialSeq: 7,
    firstResnap,
    recoveredSeq: 10,
  });
  hostController.setSnapshotHandler(handler);
  await act(async () => { await startDesktop(); });
  await waitFor(() => { expect(screen.getByRole("main")).toBeInTheDocument(); });

  await emitParts({ seq: 9, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(2); });
  await emitParts({ seq: 10, parts: { ...READY_HOST_PARTS, database: "failed" } });
  await act(async () => { firstResnap.reject(new Error("transient_fail")); });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(3); });
  await emitParts({ seq: 11, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      getExpectedFailureCopyForPart("query"),
    );
  });

  hostController.reset();
  hostController.setSnapshotHandler(_makePermanentFailureResnapshotHandler(1));
  await act(async () => { await startDesktop(); });
  await emitParts({ seq: 3, parts: { ...READY_HOST_PARTS, query: "failed" } });
  await waitFor(() => { expect(hostController.snapshotCalls).toBe(5); });
  await new Promise((done) => { setTimeout(done, 80); });
  expect(hostController.snapshotCalls).toBe(5);
}

async function _expectLateRetryRejectionDropped(options: {
  hostController: MockDesktopHost;
  lateRetry: Deferred<undefined>;
  emitParts: (params: {
    seq: number;
    parts: HostParts;
    partErrors?: HostPartErrors;
  }) => Promise<void>;
}): Promise<void> {
  const { hostController, lateRetry, emitParts } = options;
  await emitParts({
    seq: 2,
    parts: makeSinglePartState({ part: "query", state: "failed" }),
    partErrors: {
      query: { code: "internal_error", retryable: true, details: { attempt: 2 } },
    },
  });
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(hostController.retried).toHaveLength(3);
  });
  await emitParts({
    seq: 3,
    parts: makeSinglePartState({ part: "query", state: "ready" }),
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  await act(async () => {
    lateRetry.reject(new Error("late_failure"));
  });
  await emitParts({
    seq: 4,
    parts: makeSinglePartState({ part: "query", state: "failed" }),
  });
  await waitFor(() => {
    expect(getDesktopDiagnostics().parts.query).toBe("desktop_query_failed");
  });
  expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
}

/** Verifies retry error redaction, non-retryable downgrade, and late drops. */
export async function expectRetryRedactionAndLateRejection(options: {
  hostController: MockDesktopHost;
  startWithFailure: (
    part: Part,
    opts?: { retryable?: boolean },
  ) => Promise<void>;
  emitParts: (params: {
    seq: number;
    parts: HostParts;
    partErrors?: HostPartErrors;
  }) => Promise<void>;
}): Promise<void> {
  const { hostController, startWithFailure, emitParts } = options;
  const lateRetry = makeDeferred<undefined>();
  let mode: "raw" | "host" | "late" = "raw";
  hostController.setRetryHandler(async () => {
    if (mode === "raw") {
      throw new Error("MARKER_RETRY_SECRET_99");
    }
    if (mode === "host") {
      throw {
        code: "part_not_retryable",
        retryable: false,
        details: { is_failed: true },
      };
    }
    return await lateRetry.promise;
  });
  await startWithFailure("query", { retryable: true });
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(getDesktopDiagnostics().parts.query).toBe("retry_failed");
  });
  expectNoVisibleErrorCodes(screen.getByRole("alert"));
  expect(document.body.textContent).not.toContain("MARKER_RETRY_SECRET_99");
  expect(JSON.stringify(getDesktopDiagnostics())).not.toContain(
    "MARKER_RETRY_SECRET_99",
  );
  mode = "host";
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });
  expect(getDesktopDiagnostics().parts.query).toBe("part_not_retryable");
  mode = "late";
  await _expectLateRetryRejectionDropped({
    hostController,
    lateRetry,
    emitParts,
  });
}
