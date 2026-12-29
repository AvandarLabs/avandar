import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import { WatchedBackgroundJobsStoreWakeHelpers } from "./WatchedBackgroundJobsStoreWakeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  MutableWatchedJob,
  ScopeBucket,
  WatchedJobLease,
  WatchedJobReadResult,
  WatchedJobsRuntimeState,
} from "./WatchedBackgroundJobsStore.types";

const IDLE_CANCELLATION = Object.freeze({ status: "idle" as const });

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
    hasBeenActive: false,
    readSequence: 0,
    incarnation: _bumpIncarnation(state),
    owner: undefined,
    subscribers: [],
    currentLease: undefined,
    cancellation: IDLE_CANCELLATION,
    lastWokenAt: undefined,
    wakeFlight: undefined,
    snapshot: undefined,
  };
}

function _follow(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): boolean {
  const { state, scope, id } = options;
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id);
  const existing = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  if (
    existing !== undefined &&
    (existing.watches.has(idKey) ||
      existing.settled.has(idKey) ||
      existing.retired.has(idKey))
  ) {
    return false;
  }
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getOrCreateBucket({
    state,
    scope,
  });
  bucket.watches.set(
    idKey,
    _createWatchRecord({ state, scope: bucket.scope, id }),
  );
  bucket.activeIdsSnapshot = undefined;
  return true;
}

function _claim(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
}): { isOwner: boolean; changed: boolean } {
  const { state, scope, id, subscriber } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  const watch = bucket?.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id),
  );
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
    watch.owner = subscriber;
    watch.incarnation = _bumpIncarnation(state);
    watch.currentLease = undefined;
    watch.snapshot = undefined;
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
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  const watch = bucket?.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id),
  );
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
  watch.owner = watch.subscribers[0];
  watch.incarnation = _bumpIncarnation(state);
  watch.currentLease = undefined;
  watch.snapshot = undefined;
  return true;
}

function _pickLeaseRevision(options: {
  bucketScope: Readonly<JobScope>;
  explicitRevision: number | undefined;
}): number | undefined {
  const { bucketScope, explicitRevision } = options;
  const sessionSnap = JobSession.getSnapshot();
  const matchesLiveSession =
    sessionSnap.scope !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
      first: sessionSnap.scope,
      second: bucketScope,
    });
  if (
    matchesLiveSession &&
    (sessionSnap.state !== "ready" || JobSession.isTransitioning())
  ) {
    return undefined;
  }
  const rawRevision =
    explicitRevision ?? (matchesLiveSession ? sessionSnap.revision : 0);
  return rawRevision === 0 ? 0 : rawRevision;
}

function _beginRead(
  options: BeginReadOptions,
): { lease: WatchedJobLease | undefined; changed: boolean } {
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
  const leaseRevision = _pickLeaseRevision({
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
  watch.cancellation = IDLE_CANCELLATION;
  watch.currentLease = undefined;
  watch.incarnation = _bumpIncarnation(state);
  watch.snapshot = undefined;
  bucket.settled.add(idKey);
  if (wasNeverActive) {
    bucket.suppressedPanel.add(idKey);
  }
  bucket.activeIdsSnapshot = undefined;
}

function _acceptRow(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
  job: BackgroundJob.T;
}): { accepted: boolean; changed: boolean } {
  const { state, lease, job } = options;
  const remoteKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(
    lease.remoteId,
  );
  if (
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(job.id) !== remoteKey
  ) {
    return { accepted: false, changed: false };
  }
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope: lease.scope,
  })!;
  const watch = bucket.watches.get(remoteKey)!;
  if (BackgroundJobPolling.isActive(job)) {
    watch.lastRow = job;
    watch.hasBeenActive = true;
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
  const leaseIsCurrent = WatchedBackgroundJobsStoreScopeHelpers.isLeaseCurrent({
    state,
    lease,
  });
  if (!leaseIsCurrent) {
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
  return _acceptRow({ state, lease, job: normalized.job });
}

/**
 * Watch registration, subscriber election, leased read fencing, and settlement
 * transitions used exclusively by `WatchedBackgroundJobsStore`.
 */
export const WatchedBackgroundJobsStoreWatchHelpers = {
  follow: _follow,
  claim: _claim,
  release: _release,
  beginRead: _beginRead,
  acceptRead: _acceptRead,
};
