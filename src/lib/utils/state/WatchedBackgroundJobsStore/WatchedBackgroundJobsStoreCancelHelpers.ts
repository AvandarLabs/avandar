import { match } from "ts-pattern";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  CancelLease,
  CancelOutcome,
  MutableWatchedJob,
  WatchedJobCancellationState,
  WatchedJobLease,
  WatchedJobsRuntimeState,
} from "./WatchedBackgroundJobsStore.types";

function _makeIdleCancellation(attempt: number): WatchedJobCancellationState {
  return Object.freeze({
    status: "idle" as const,
    awaitingConfirmation: false,
    feedback: undefined,
    attempt,
  });
}

function _isSameCancelLease(options: {
  first: Readonly<CancelLease>;
  second: Readonly<CancelLease>;
}): boolean {
  const { first, second } = options;
  return (
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: first.scope,
      second: second.scope,
    }) &&
    first.revision === second.revision &&
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(first.remoteId) ===
      WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(second.remoteId) &&
    first.incarnation === second.incarnation &&
    first.attempt === second.attempt
  );
}

function _isCancelSessionFencedOut(lease: Readonly<CancelLease>): boolean {
  if (WatchedBackgroundJobsStoreScopeHelpers.isSessionUninitialized()) {
    return false;
  }
  const sessionSnap = JobSession.getSnapshot();
  return (
    JobSession.isTransitioning() ||
    sessionSnap.state !== "ready" ||
    !JobSession.isCurrent(lease.scope, lease.revision)
  );
}

function _canBeginCancel(options: {
  watch: MutableWatchedJob;
  revision: number;
}): boolean {
  const { watch, revision } = options;
  const confirmedForRevision =
    WatchedBackgroundJobsStoreScopeHelpers.isSessionUninitialized() ||
    watch.confirmedRevision === revision;
  return (
    watch.status === "active" &&
    watch.owner !== undefined &&
    watch.lastRow !== undefined &&
    confirmedForRevision &&
    BackgroundJobPolling.isActive(watch.lastRow) &&
    !watch.hasTransientReadFailure &&
    watch.cancellation.status === "idle" &&
    !watch.cancellation.awaitingConfirmation
  );
}

function _beginCancel(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): { lease: CancelLease | undefined; changed: boolean } {
  const { state, scope, id } = options;
  const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;
  const bucket = scopeHelpers.getBucket({ state, scope });
  const watch = bucket?.watches.get(scopeHelpers.normalizeJobId(id));
  if (bucket === undefined || watch === undefined) {
    return { lease: undefined, changed: false };
  }
  const revision = scopeHelpers.pickLeaseRevision({
    bucketScope: bucket.scope,
    explicitRevision: undefined,
  });
  if (revision === undefined || !_canBeginCancel({ watch, revision })) {
    return { lease: undefined, changed: false };
  }
  watch.cancelAttempt += 1;
  const lease: CancelLease = Object.freeze({
    scope: bucket.scope,
    revision,
    remoteId: watch.remoteId,
    incarnation: watch.incarnation,
    attempt: watch.cancelAttempt,
  });
  watch.cancelLease = lease;
  watch.cancelReconcileAfterSequence = undefined;
  watch.pendingCancelFeedback = undefined;
  watch.cancellation = Object.freeze({
    status: "pending" as const,
    awaitingConfirmation: false,
    feedback: undefined,
    attempt: watch.cancelAttempt,
  });
  watch.snapshot = undefined;
  return { lease, changed: true };
}

function _applySettlementState(options: {
  watch: MutableWatchedJob;
  attempt: number;
  outcome: CancelOutcome;
}): void {
  const { watch, attempt, outcome } = options;
  const settled = match(outcome)
    .returnType<{
      status: "idle" | "pending";
      feedback?: "cancelFailed";
      pendingFeedback?: "refused";
    }>()
    .with("accepted", () => {
      return { status: "pending" };
    })
    .with("refused", () => {
      return { status: "idle", pendingFeedback: "refused" };
    })
    .with("transient", "unavailable", () => {
      return { status: "idle", feedback: "cancelFailed" };
    })
    .with("stale", () => {
      return { status: "idle" };
    })
    .exhaustive();
  watch.pendingCancelFeedback = settled.pendingFeedback;
  watch.cancellation = Object.freeze({
    status: settled.status,
    awaitingConfirmation: true,
    feedback: settled.feedback,
    attempt,
  });
}

function _getMatchingCancelWatch(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<CancelLease>;
}): MutableWatchedJob | undefined {
  const { state, lease } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope: lease.scope,
  });
  const watch = bucket?.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(lease.remoteId),
  );
  if (
    watch === undefined ||
    watch.status !== "active" ||
    watch.incarnation !== lease.incarnation ||
    watch.cancelLease === undefined ||
    !_isSameCancelLease({ first: watch.cancelLease, second: lease }) ||
    _isCancelSessionFencedOut(lease)
  ) {
    return undefined;
  }
  return watch;
}

function _settleCancel(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<CancelLease>;
  outcome: CancelOutcome;
}): boolean {
  const watch = _getMatchingCancelWatch(options);
  if (watch === undefined) {
    return false;
  }
  // Invalidate any prior in-flight read sequence before authoritative refetch.
  watch.readSequence += 1;
  watch.hasTransientReadFailure = false;
  watch.currentLease = undefined;
  watch.verifiedLease = undefined;
  watch.cancelLease = undefined;
  watch.cancelReconcileAfterSequence = watch.readSequence;
  _applySettlementState({
    watch,
    attempt: options.lease.attempt,
    outcome: options.outcome,
  });
  watch.snapshot = undefined;
  return true;
}

function _abandonCancel(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<CancelLease>;
}): boolean {
  const watch = _getMatchingCancelWatch(options);
  if (watch === undefined) {
    return false;
  }
  watch.readSequence += 1;
  watch.hasTransientReadFailure = false;
  watch.currentLease = undefined;
  watch.verifiedLease = undefined;
  watch.cancelLease = undefined;
  watch.cancelReconcileAfterSequence = watch.readSequence;
  watch.pendingCancelFeedback = undefined;
  watch.cancellation = Object.freeze({
    status: "pending" as const,
    awaitingConfirmation: true,
    feedback: undefined,
    attempt: options.lease.attempt,
  });
  watch.snapshot = undefined;
  return true;
}

function _reconcileAcceptedActiveRead(options: {
  watch: MutableWatchedJob;
  lease: Readonly<WatchedJobLease>;
}): void {
  const { watch, lease } = options;
  if (watch.cancelLease !== undefined) {
    const isOrphaned =
      watch.cancelLease.incarnation !== lease.incarnation ||
      watch.cancelLease.revision !== lease.revision;
    if (isOrphaned) {
      watch.cancelLease = undefined;
      watch.cancelReconcileAfterSequence = undefined;
      watch.pendingCancelFeedback = undefined;
      watch.cancellation = _makeIdleCancellation(watch.cancelAttempt);
    }
    return;
  }
  if (!watch.cancellation.awaitingConfirmation) {
    return;
  }
  if (
    watch.cancelReconcileAfterSequence === undefined ||
    lease.readSequence > watch.cancelReconcileAfterSequence
  ) {
    const confirmedFeedback =
      watch.pendingCancelFeedback ?? watch.cancellation.feedback;
    watch.cancelReconcileAfterSequence = undefined;
    watch.pendingCancelFeedback = undefined;
    watch.cancellation = Object.freeze({
      status: "idle" as const,
      awaitingConfirmation: false,
      feedback: confirmedFeedback,
      attempt: watch.cancelAttempt,
    });
  }
}

function _recordReadFailure(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
}): boolean {
  const target = WatchedBackgroundJobsStoreScopeHelpers.getCurrentLeaseTarget({
    state: options.state,
    lease: options.lease,
  });
  if (target === undefined || target.watch.hasTransientReadFailure) {
    return false;
  }
  target.watch.hasTransientReadFailure = true;
  target.watch.snapshot = undefined;
  return true;
}

/**
 * Cancellation lease reservation, fenced settlement, active-read
 * reconciliation, and transient read-failure tracking used exclusively by
 * `WatchedBackgroundJobsStoreUpdaters` and
 * `WatchedBackgroundJobsStoreWatchHelpers`.
 */
export const WatchedBackgroundJobsStoreCancelHelpers = {
  /** Builds a frozen idle cancellation state for `attempt`. */
  makeIdleCancellation: _makeIdleCancellation,
  /** Reserves an exclusive fenced `CancelLease` for a confirmed active row. */
  beginCancel: _beginCancel,
  /** Settles a matching `CancelLease` and invalidates prior read sequences. */
  settleCancel: _settleCancel,
  /** Transitions an abandoned in-flight lease to awaiting-confirmation mode. */
  abandonCancel: _abandonCancel,
  /** Clears orphaned or confirmed cancellation gates on fresh active reads. */
  reconcileAcceptedActiveRead: _reconcileAcceptedActiveRead,
  /** Records a transient read failure on a current read lease. */
  recordReadFailure: _recordReadFailure,
};
