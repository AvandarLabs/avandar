import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  CurrentLeaseTarget,
  MutableWatchedJob,
  ScopeBucket,
  WatchedBackgroundJob,
  WatchedJobLease,
  WatchedJobMirrorState,
  WatchedJobsRuntimeState,
} from "./WatchedBackgroundJobsStore.types";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";

const EMPTY_ACTIVE_IDS: readonly BackgroundJob.Id[] = Object.freeze([]);

function _normalizeScope(scope: Readonly<JobScope>): JobScope {
  return BackgroundJobKeys.scope(scope)[1];
}

function _makeScopeKey(scope: Readonly<JobScope>): string {
  return JSON.stringify(BackgroundJobKeys.scope(scope));
}

function _normalizeJobId(id: BackgroundJob.Id): string {
  return id.toLowerCase();
}

function _isSameScope(options: {
  first: Readonly<JobScope>;
  second: Readonly<JobScope>;
}): boolean {
  const { first, second } = options;
  if (
    first.platform !== second.platform ||
    first.userId !== second.userId ||
    first.generation !== second.generation
  ) {
    return false;
  }
  if (first.platform === "desktop" && second.platform === "desktop") {
    return first.mainGeneration === second.mainGeneration;
  }
  return true;
}

function _isSameLease(options: {
  first: Readonly<WatchedJobLease>;
  second: Readonly<WatchedJobLease>;
}): boolean {
  const { first, second } = options;
  return (
    _isSameScope({ first: first.scope, second: second.scope }) &&
    first.revision === second.revision &&
    _normalizeJobId(first.remoteId) === _normalizeJobId(second.remoteId) &&
    first.incarnation === second.incarnation &&
    first.observer === second.observer &&
    first.readSequence === second.readSequence
  );
}

function _createInitialState(): WatchedJobsRuntimeState {
  return {
    version: 0,
    incarnationCounter: 0,
    scopes: new Map<string, ScopeBucket>(),
  };
}

function _getBucket(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
}): ScopeBucket | undefined {
  return options.state.scopes.get(_makeScopeKey(options.scope));
}

function _getOrCreateBucket(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
}): ScopeBucket {
  const key = _makeScopeKey(options.scope);
  const existing = options.state.scopes.get(key);
  if (existing !== undefined) {
    return existing;
  }
  const created: ScopeBucket = {
    scope: _normalizeScope(options.scope),
    watches: new Map<string, MutableWatchedJob>(),
    localIds: new Map<string, JobId>(),
    settled: new Set<string>(),
    retired: new Set<string>(),
    dismissed: new Set<string>(),
    suppressedPanel: new Set<string>(),
    activeIdsSnapshot: undefined,
  };
  options.state.scopes.set(key, created);
  return created;
}

function _invalidateWatchSnapshot(watch: MutableWatchedJob | undefined): void {
  if (watch !== undefined) {
    watch.snapshot = undefined;
  }
}

function _buildPublicSnapshot(options: {
  bucket: ScopeBucket;
  watch: MutableWatchedJob;
}): WatchedBackgroundJob {
  const { bucket, watch } = options;
  if (watch.snapshot !== undefined) {
    return watch.snapshot;
  }
  const idKey = _normalizeJobId(watch.remoteId);
  const built: WatchedBackgroundJob = Object.freeze({
    scope: watch.scope,
    remoteId: watch.remoteId,
    status: watch.status,
    localId: bucket.localIds.get(idKey),
    lastRow: watch.lastRow,
    confirmedRevision: watch.confirmedRevision,
    hasTransientReadFailure: watch.hasTransientReadFailure,
    readSequence: watch.readSequence,
    incarnation: watch.incarnation,
    owner: watch.owner,
    currentLease: watch.currentLease,
    cancellation: watch.cancellation,
    lastWokenAt: watch.lastWokenAt,
    wakeInFlight: watch.wakeFlight !== undefined,
    dismissed: bucket.dismissed.has(idKey),
    suppressPanelEntry: bucket.suppressedPanel.has(idKey),
  });
  watch.snapshot = built;
  return built;
}

function _isSessionUninitialized(): boolean {
  const sessionSnap = JobSession.getSnapshot();
  return (
    sessionSnap.revision === 0 &&
    sessionSnap.state === "checking" &&
    sessionSnap.scope === undefined &&
    !JobSession.isTransitioning()
  );
}

function _pickLeaseRevision(options: {
  bucketScope: Readonly<JobScope>;
  explicitRevision: number | undefined;
}): number | undefined {
  const { bucketScope, explicitRevision } = options;
  if (_isSessionUninitialized()) {
    const rawRevision = explicitRevision ?? 0;
    return rawRevision === 0 ? 0 : rawRevision;
  }
  const sessionSnap = JobSession.getSnapshot();
  if (
    JobSession.isTransitioning() ||
    sessionSnap.state !== "ready" ||
    sessionSnap.scope === undefined ||
    !_isSameScope({ first: sessionSnap.scope, second: bucketScope })
  ) {
    return undefined;
  }
  const candidateRevision = explicitRevision ?? sessionSnap.revision;
  if (!JobSession.isCurrent(bucketScope, candidateRevision)) {
    return undefined;
  }
  return candidateRevision === 0 ? 0 : candidateRevision;
}

function _isScopeAllowedByLiveSession(scope: Readonly<JobScope>): boolean {
  if (_isSessionUninitialized()) {
    return true;
  }
  if (JobSession.isTransitioning()) {
    return false;
  }
  const sessionSnap = JobSession.getSnapshot();
  if (
    sessionSnap.scope === undefined ||
    (sessionSnap.state !== "ready" && sessionSnap.state !== "suspended")
  ) {
    return false;
  }
  return _isSameScope({ first: sessionSnap.scope, second: scope });
}

function _isSessionFencedOut(lease: Readonly<WatchedJobLease>): boolean {
  if (_isSessionUninitialized()) {
    return false;
  }
  const sessionSnap = JobSession.getSnapshot();
  return (
    JobSession.isTransitioning() ||
    sessionSnap.state !== "ready" ||
    !JobSession.isCurrent(lease.scope, lease.revision)
  );
}

function _getCurrentLeaseTarget(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
}): CurrentLeaseTarget | undefined {
  const { state, lease } = options;
  const bucket = _getBucket({ state, scope: lease.scope });
  if (bucket === undefined) {
    return undefined;
  }
  const watch = bucket.watches.get(_normalizeJobId(lease.remoteId));
  if (watch === undefined || watch.status !== "active") {
    return undefined;
  }
  if (
    watch.incarnation !== lease.incarnation ||
    watch.owner !== lease.observer ||
    watch.readSequence !== lease.readSequence ||
    watch.currentLease === undefined ||
    !_isSameLease({ first: watch.currentLease, second: lease }) ||
    _isSessionFencedOut(lease)
  ) {
    return undefined;
  }
  return { bucket, watch };
}

function _getActiveIds(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
}): readonly BackgroundJob.Id[] {
  const bucket = _getBucket(options);
  if (bucket === undefined) {
    return EMPTY_ACTIVE_IDS;
  }
  if (bucket.activeIdsSnapshot !== undefined) {
    return bucket.activeIdsSnapshot;
  }
  const active = Object.freeze(
    Array.from(bucket.watches.values())
      .filter((watch) => {
        return watch.status === "active";
      })
      .map((watch) => {
        return watch.remoteId;
      }),
  );
  bucket.activeIdsSnapshot = active;
  return active;
}

function _getMirrorState(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): WatchedJobMirrorState {
  const { state, scope, id } = options;
  const bucket = _getBucket({ state, scope });
  if (bucket === undefined) {
    return {
      localId: undefined,
      settled: false,
      retired: false,
      dismissed: false,
      suppressPanelEntry: false,
      hasBeenActive: false,
    };
  }
  const idKey = _normalizeJobId(id);
  return {
    localId: bucket.localIds.get(idKey),
    settled: bucket.settled.has(idKey),
    retired: bucket.retired.has(idKey),
    dismissed: bucket.dismissed.has(idKey),
    suppressPanelEntry: bucket.suppressedPanel.has(idKey),
    hasBeenActive: bucket.watches.get(idKey)?.hasBeenActive === true,
  };
}

/**
 * Scope normalization, bucket lookup, lease fencing, and snapshot helpers used
 * exclusively by `WatchedBackgroundJobsStore`,
 * `WatchedBackgroundJobsStoreWatchHelpers`,
 * `WatchedBackgroundJobsStoreWakeHelpers`,
 * `WatchedBackgroundJobsStoreCancelHelpers`,
 * `WatchedBackgroundJobsStoreUpdaters`, `BackgroundJobProgressMirror`,
 * `BackgroundJobProgressMirrorHelpers`, `BackgroundJobReadHelpers`,
 * `BackgroundJobReadExecHelpers`, `BackgroundJobCancelHelpers`,
 * `useBackgroundJob`, and `JobProgressPanel`.
 */
export const WatchedBackgroundJobsStoreScopeHelpers = {
  /** Returns a frozen, canonical copy of `scope`. */
  normalizeScope: _normalizeScope,
  /** Serializes a canonical `scope` into a collision-free map key. */
  makeScopeKey: _makeScopeKey,
  /** Lowercases a remote job ID for consistent map lookup. */
  normalizeJobId: _normalizeJobId,
  /** Compares two scopes by platform, user ID, and generation fields. */
  isSameScope: _isSameScope,
  /** Compares two leases across all six identity fields. */
  isSameLease: _isSameLease,
  /** Creates an empty root runtime state for the store. */
  createInitialState: _createInitialState,
  /** Looks up the existing bucket for `scope`, if present. */
  getBucket: _getBucket,
  /** Looks up or creates the isolated bucket for `scope`. */
  getOrCreateBucket: _getOrCreateBucket,
  /** Clears a watch's cached frozen snapshot after mutation. */
  invalidateWatchSnapshot: _invalidateWatchSnapshot,
  /** Returns a cached frozen public snapshot for `watch`. */
  buildPublicSnapshot: _buildPublicSnapshot,
  /** Reports whether `JobSession` has not entered a live lifecycle yet. */
  isSessionUninitialized: _isSessionUninitialized,
  /** Reports whether `scope` matches the live ready or suspended owner. */
  isScopeAllowedByLiveSession: _isScopeAllowedByLiveSession,
  /** Picks a fenced revision for `beginRead`, or `undefined` when fenced. */
  pickLeaseRevision: _pickLeaseRevision,
  /** Returns the active `{ bucket, watch }` when `lease` is still current. */
  getCurrentLeaseTarget: _getCurrentLeaseTarget,
  /** Returns the cached list of active remote job IDs in `scope`. */
  getActiveIds: _getActiveIds,
  /** Returns panel-mirror linkage and suppression flags for `(scope, id)`. */
  getMirrorState: _getMirrorState,
};
