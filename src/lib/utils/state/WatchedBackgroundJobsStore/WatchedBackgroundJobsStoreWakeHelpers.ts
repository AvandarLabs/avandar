import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "./WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  MutableWatchedJob,
  WatchedJobLease,
  WatchedJobsRuntimeState,
} from "./WatchedBackgroundJobsStore.types";

function _canReserveWake(options: {
  watch: MutableWatchedJob;
  lease: Readonly<WatchedJobLease>;
  now: number;
}): boolean {
  const { watch, lease, now } = options;
  const hasVerifiedLease =
    watch.verifiedLease !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameLease({
      first: watch.verifiedLease,
      second: lease,
    });
  if (
    watch.lastRow === undefined ||
    watch.wakeFlight !== undefined ||
    !hasVerifiedLease
  ) {
    return false;
  }
  return BackgroundJobPolling.shouldWake({
    job: watch.lastRow,
    now,
    lastWokenAt: watch.lastWokenAt,
    isCancelling: watch.cancellation.status === "pending",
  });
}

function _reserveWake(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
  now: number;
}): { reserved: boolean; changed: boolean } {
  const { state, lease, now } = options;
  const leaseIsCurrent = WatchedBackgroundJobsStoreScopeHelpers.isLeaseCurrent({
    state,
    lease,
  });
  if (!leaseIsCurrent) {
    return { reserved: false, changed: false };
  }
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope: lease.scope,
  })!;
  const watch = bucket.watches.get(
    WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(lease.remoteId),
  )!;
  if (!_canReserveWake({ watch, lease, now })) {
    return { reserved: false, changed: false };
  }
  watch.lastWokenAt = now;
  watch.wakeFlight = lease;
  watch.snapshot = undefined;
  return { reserved: true, changed: true };
}

function _settleWake(options: {
  state: WatchedJobsRuntimeState;
  lease: Readonly<WatchedJobLease>;
}): boolean {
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
    watch.wakeFlight === undefined ||
    !WatchedBackgroundJobsStoreScopeHelpers.isSameLease({
      first: watch.wakeFlight,
      second: lease,
    })
  ) {
    return false;
  }
  watch.wakeFlight = undefined;
  watch.snapshot = undefined;
  return true;
}

function _clearScope(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
}): { changed: boolean; finishLocalIds: JobId[] } {
  const { state, scope } = options;
  const scopeKey = WatchedBackgroundJobsStoreScopeHelpers.makeScopeKey(scope);
  const bucket = state.scopes.get(scopeKey);
  const finishLocalIds =
    WatchedBackgroundJobsStoreScopeHelpers.collectScopedPanelJobIds({
      bucket,
      scope,
    });
  if (bucket === undefined) {
    return { changed: false, finishLocalIds };
  }
  state.scopes.delete(scopeKey);
  return { changed: true, finishLocalIds };
}

function _bindLocalId(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  localId: JobId;
}): boolean {
  const { state, scope, id, localId } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getOrCreateBucket({
    state,
    scope,
  });
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id);
  if (bucket.localIds.get(idKey) === localId) {
    return false;
  }
  bucket.localIds.set(idKey, localId);
  WatchedBackgroundJobsStoreScopeHelpers.invalidateWatchSnapshot(
    bucket.watches.get(idKey),
  );
  return true;
}

function _detachLocalId(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): { localId: JobId | undefined; changed: boolean } {
  const { state, scope, id } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  if (bucket === undefined) {
    return { localId: undefined, changed: false };
  }
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id);
  const localId = bucket.localIds.get(idKey);
  if (localId === undefined) {
    return { localId: undefined, changed: false };
  }
  bucket.localIds.delete(idKey);
  WatchedBackgroundJobsStoreScopeHelpers.invalidateWatchSnapshot(
    bucket.watches.get(idKey),
  );
  return { localId, changed: true };
}

function _markPanelSuppressed(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): boolean {
  const { state, scope, id } = options;
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getOrCreateBucket({
    state,
    scope,
  });
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id);
  if (bucket.suppressedPanel.has(idKey)) {
    return false;
  }
  bucket.suppressedPanel.add(idKey);
  WatchedBackgroundJobsStoreScopeHelpers.invalidateWatchSnapshot(
    bucket.watches.get(idKey),
  );
  return true;
}

function _setCancelPendingForTests(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  isCancelling: boolean;
}): boolean {
  const { state, scope, id, isCancelling } = options;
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
  watch.cancellation = Object.freeze({
    status: isCancelling ? "pending" : "idle",
  });
  watch.snapshot = undefined;
  return true;
}

function _hasMissingLocalIds(state: WatchedJobsRuntimeState): boolean {
  return Array.from(state.scopes.values()).some((bucket) => {
    return Array.from(bucket.localIds.values()).some((localId) => {
      return JobProgressStore.getJob(localId) === undefined;
    });
  });
}

function _pruneMissingLocalIds(state: WatchedJobsRuntimeState): boolean {
  let changed = false;
  Array.from(state.scopes.values()).forEach((bucket) => {
    Array.from(bucket.localIds.entries()).forEach(([idKey, localId]) => {
      if (JobProgressStore.getJob(localId) !== undefined) {
        return;
      }
      bucket.localIds.delete(idKey);
      if (bucket.settled.has(idKey)) {
        bucket.dismissed.add(idKey);
      }
      WatchedBackgroundJobsStoreScopeHelpers.invalidateWatchSnapshot(
        bucket.watches.get(idKey),
      );
      changed = true;
    });
  });
  return changed;
}

function _retire(options: {
  state: WatchedJobsRuntimeState;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
}): { changed: boolean; finishLocalId?: JobId } {
  const { state, scope, id } = options;
  const idKey = WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(id);
  const existing = WatchedBackgroundJobsStoreScopeHelpers.getBucket({
    state,
    scope,
  });
  if (
    existing !== undefined &&
    existing.retired.has(idKey) &&
    !existing.watches.has(idKey) &&
    !existing.localIds.has(idKey)
  ) {
    return { changed: false };
  }
  const bucket = WatchedBackgroundJobsStoreScopeHelpers.getOrCreateBucket({
    state,
    scope,
  });
  const finishLocalId = bucket.localIds.get(idKey);
  bucket.localIds.delete(idKey);
  bucket.watches.delete(idKey);
  bucket.settled.delete(idKey);
  bucket.dismissed.delete(idKey);
  bucket.suppressedPanel.delete(idKey);
  bucket.retired.add(idKey);
  bucket.activeIdsSnapshot = undefined;
  return { changed: true, finishLocalId };
}

/**
 * Wake-budget reservation, retirement, scope teardown, panel-link attachment,
 * and dismissal-pruning helpers used exclusively by
 * `WatchedBackgroundJobsStore` and `WatchedBackgroundJobsStoreWatchHelpers`.
 */
export const WatchedBackgroundJobsStoreWakeHelpers = {
  reserveWake: _reserveWake,
  settleWake: _settleWake,
  retire: _retire,
  clearScope: _clearScope,
  bindLocalId: _bindLocalId,
  detachLocalId: _detachLocalId,
  markPanelSuppressed: _markPanelSuppressed,
  setCancelPendingForTests: _setCancelPendingForTests,
  hasMissingLocalIds: _hasMissingLocalIds,
  pruneMissingLocalIds: _pruneMissingLocalIds,
};
