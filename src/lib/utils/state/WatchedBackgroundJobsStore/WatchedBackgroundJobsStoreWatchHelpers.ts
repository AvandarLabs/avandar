import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStoreCancelHelpers } from "./WatchedBackgroundJobsStoreCancelHelpers";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import { WatchedBackgroundJobsStoreWakeHelpers } from "./WatchedBackgroundJobsStoreWakeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  MutableWatchedJob,
  ScopeBucket,
  WatchedJobLease,
  WatchedJobReadResult,
  WatchedJobsRuntimeState,
} from "./WatchedBackgroundJobsStore.types";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";

type NormalizedReadResult =
  | Readonly<{ kind: "row"; job: BackgroundJob.T }>
  | Readonly<{ kind: "missing" }>
  | Readonly<{ kind: "denied" }>;

type BeginReadOptions = {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber?: string;
  revision?: number;
};

type AcceptRowOptions = {
  state: WatchedJobsRuntimeState;
  bucket: ScopeBucket;
  watch: MutableWatchedJob;
  lease: Readonly<WatchedJobLease>;
  job: BackgroundJob.T;
};

function _normalizeReadResult(
  result: WatchedJobReadResult,
): NormalizedReadResult {
  if (result === undefined) {
    return { kind: "missing" };
  }
  if ("kind" in result) {
    return result;
  }
  return { kind: "row", job: result };
}

function _bumpIncarnation(state: WatchedJobsRuntimeState): number {
  state.incarnationCounter += 1;
  return state.incarnationCounter;
}

function _createWatchRecord(options: {
  state: WatchedJobsRuntimeState;
  scope: JobScope;
  id: BackgroundJob.Id;
}): MutableWatchedJob {
  const { state, scope, id } = options;
  return {
    scope,
    remoteId: id,
    status: "active",
    lastRow: undefined,
    confirmedRevision: undefined,
    hasBeenActive: false,
    hasTransientReadFailure: false,
    readSequence: 0,
    incarnation: _bumpIncarnation(state),
    owner: undefined,
    subscribers: [],
    currentLease: undefined,
    verifiedLease: undefined,
    cancellation:
      WatchedBackgroundJobsStoreCancelHelpers.makeIdleCancellation(0),
    cancelAttempt: 0,
    cancelLease: undefined,
    cancelReconcileAfterSequence: undefined,
    pendingCancelFeedback: undefined,
    lastWokenAt: undefined,
    wakeFlight: undefined,
    snapshot: undefined,
  };
}

function _follow(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  startedAtSequence?: number;
}): boolean {
  const { state, scope, id, startedAtSequence } = options;
  const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;
  if (!scopeHelpers.isScopeAllowedByLiveSession(scope)) {
    return false;
  }
  const idKey = scopeHelpers.normalizeJobId(id);
  const existing = scopeHelpers.getBucket({ state, scope });
  if (existing !== undefined) {
    if (
      existing.watches.has(idKey) ||
      existing.settled.has(idKey) ||
      existing.dismissed.has(idKey)
    ) {
      return false;
    }
    const retiredAt = existing.retiredAt.get(idKey);
    if (retiredAt !== undefined) {
      if (startedAtSequence === undefined || startedAtSequence < retiredAt) {
        return false;
      }
      existing.retiredAt.delete(idKey);
    }
  }
  const bucket = scopeHelpers.getOrCreateBucket({ state, scope });
  bucket.watches.set(
    idKey,
    _createWatchRecord({ state, scope: bucket.scope, id }),
  );
  bucket.activeIdsSnapshot = undefined;
  return true;
}

function _resetWatchOwnership(options: {
  state: WatchedJobsRuntimeState;
  watch: MutableWatchedJob;
  owner: string | undefined;
}): void {
  const { state, watch, owner } = options;
  watch.owner = owner;
  watch.incarnation = _bumpIncarnation(state);
  watch.currentLease = undefined;
  watch.verifiedLease = undefined;
  watch.snapshot = undefined;
}

function _claim(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
}): { isOwner: boolean; changed: boolean } {
  const { state, scope, id, subscriber } = options;
  const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;
  if (!scopeHelpers.isScopeAllowedByLiveSession(scope)) {
    return { isOwner: false, changed: false };
  }
  const bucket = scopeHelpers.getBucket({ state, scope });
  const watch = bucket?.watches.get(scopeHelpers.normalizeJobId(id));
  if (watch === undefined || watch.status !== "active") {
    return { isOwner: false, changed: false };
  }
  if (!watch.subscribers.includes(subscriber)) {
    watch.subscribers.push(subscriber);
  }
  if (watch.owner === subscriber) {
    return { isOwner: true, changed: false };
  }
  if (watch.owner === undefined) {
    _resetWatchOwnership({ state, watch, owner: subscriber });
    return { isOwner: true, changed: true };
  }
  return { isOwner: false, changed: false };
}

function _release(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
}): boolean {
  const { state, scope, id, subscriber } = options;
  const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;
  const bucket = scopeHelpers.getBucket({ state, scope });
  const watch = bucket?.watches.get(scopeHelpers.normalizeJobId(id));
  if (watch === undefined) {
    return false;
  }
  const subscriberIndex = watch.subscribers.indexOf(subscriber);
  if (subscriberIndex === -1 && watch.owner !== subscriber) {
    return false;
  }
  if (subscriberIndex !== -1) {
    watch.subscribers.splice(subscriberIndex, 1);
  }
  if (watch.owner !== subscriber) {
    return false;
  }
  _resetWatchOwnership({ state, watch, owner: watch.subscribers[0] });
  return true;
}

function _beginRead(options: BeginReadOptions): {
  lease: WatchedJobLease | undefined;
  changed: boolean;
} {
  const { state, scope, id, subscriber, revision } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  const watch = bucket?.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id),
  );
  if (
    bucket === undefined ||
    watch === undefined ||
    watch.status !== "active" ||
    watch.owner === undefined ||
    (subscriber !== undefined && watch.owner !== subscriber)
  ) {
    return { lease: undefined, changed: false };
  }
  const leaseRevision =
    WatchedBackgroundJobsStoreScopeHelpers.pickLeaseRevision({
      bucketScope: bucket.scope,
      explicitRevision: revision,
    });
  if (leaseRevision === undefined) {
    return { lease: undefined, changed: false };
  }
  watch.readSequence += 1;
  const lease: WatchedJobLease = Object.freeze({
    scope: bucket.scope,
    revision: leaseRevision,
    remoteId: watch.remoteId,
    incarnation: watch.incarnation,
    observer: watch.owner,
    readSequence: watch.readSequence,
  });
  watch.currentLease = lease;
  watch.verifiedLease = undefined;
  watch.snapshot = undefined;
  return { lease, changed: true };
}

function _applyTerminalRow(options: {
  state: WatchedJobsRuntimeState;
  bucket: ScopeBucket;
  watch: MutableWatchedJob;
  job: BackgroundJob.T;
}): void {
  const { state, bucket, watch, job } = options;
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(
    watch.remoteId,
  );
  const wasNeverActive =
    !watch.hasBeenActive &&
    watch.lastRow === undefined &&
    !bucket.localIds.has(idKey);
  watch.status = "settled";
  watch.lastRow = job;
  watch.confirmedRevision = undefined;
  watch.hasTransientReadFailure = false;
  watch.cancelLease = undefined;
  watch.cancelReconcileAfterSequence = undefined;
  watch.pendingCancelFeedback = undefined;
  watch.cancellation =
    WatchedBackgroundJobsStoreCancelHelpers.makeIdleCancellation(
      watch.cancelAttempt,
    );
  watch.currentLease = undefined;
  watch.verifiedLease = undefined;
  watch.incarnation = _bumpIncarnation(state);
  watch.snapshot = undefined;
  bucket.settled.add(idKey);
  if (wasNeverActive) {
    bucket.suppressedPanel.add(idKey);
  }
  bucket.activeIdsSnapshot = undefined;
}

function _acceptRow(options: AcceptRowOptions): {
  accepted: boolean;
  changed: boolean;
} {
  const { state, bucket, watch, lease, job } = options;
  const remoteKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(
    lease.remoteId,
  );
  if (
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(job.id) !== remoteKey
  ) {
    return { accepted: false, changed: false };
  }
  if (BackgroundJobPolling.isActive(job)) {
    watch.lastRow = job;
    watch.confirmedRevision = lease.revision;
    watch.hasBeenActive = true;
    watch.hasTransientReadFailure = false;
    watch.verifiedLease = lease;
    WatchedBackgroundJobsStoreCancelHelpers.reconcileAcceptedActiveRead({
      watch,
      lease,
    });
    watch.snapshot = undefined;
    return { accepted: true, changed: true };
  }
  _applyTerminalRow({ state, bucket, watch, job });
  return { accepted: true, changed: true };
}

function _acceptRead(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
  result: WatchedJobReadResult;
}): { accepted: boolean; changed: boolean; finishLocalId?: JobId } {
  const { state, lease, result } = options;
  const target = WatchedBackgroundJobsStoreScopeHelpers.getCurrentLeaseTarget({
    state,
    lease,
  });
  if (target === undefined) {
    return { accepted: false, changed: false };
  }
  const normalized = _normalizeReadResult(result);
  if (normalized.kind === "missing" || normalized.kind === "denied") {
    const retired = WatchedBackgroundJobsStoreWakeHelpers.retire({
      state,
      scope: lease.scope,
      id: lease.remoteId,
    });
    return { accepted: true, ...retired };
  }
  return _acceptRow({
    state,
    bucket: target.bucket,
    watch: target.watch,
    lease,
    job: normalized.job,
  });
}

/**
 * Watch registration, subscriber election, leased read fencing, and settlement
 * transitions used exclusively by `WatchedBackgroundJobsStoreUpdaters`.
 */
export const WatchedBackgroundJobsStoreWatchHelpers = {
  /** Registers an active watch in `scope` if not tracked or marked. */
  follow: _follow,
  /** Elects `subscriber` as polling owner or queues it for handover. */
  claim: _claim,
  /** Releases `subscriber` and hands polling ownership to the next waiter. */
  release: _release,
  /** Starts a fenced read sequence for the elected polling owner. */
  beginRead: _beginRead,
  /** Applies a read row, missing, or denied result when `lease` is current. */
  acceptRead: _acceptRead,
};
