import { isNavigatorOnline } from "$/platform/isNavigatorOnline";
import { BackgroundJobProgressMirrorHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirrorHelpers";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  ActiveMirrorEntryContext,
  BackgroundJobProgressMirrorShowOptions,
} from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirrorHelpers";
import type { JobId } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";

export type { BackgroundJobProgressMirrorShowOptions } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirrorHelpers";

function _show(
  options: BackgroundJobProgressMirrorShowOptions,
): JobId | undefined {
  const { scope, job } = options;
  const helpers = BackgroundJobProgressMirrorHelpers;
  if (
    !WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(scope)
  ) {
    return undefined;
  }
  const isActive = BackgroundJobPolling.isActive(job);
  const initialState = WatchedBackgroundJobsStore.getMirrorState(scope, job.id);
  if (helpers.isMirrorBlocked({ mirrorState: initialState, isActive })) {
    return undefined;
  }
  if (initialState.localId !== undefined) {
    if (JobProgressStore.getJob(initialState.localId) !== undefined) {
      return JobProgressStore.putBackgroundJob(
        initialState.localId,
        helpers.makeJobEntry(options),
      );
    }
    WatchedBackgroundJobsStore.pruneDismissed();
    if (!isActive) {
      return undefined;
    }
  }
  const refreshed = WatchedBackgroundJobsStore.getMirrorState(scope, job.id);
  if (helpers.isMirrorBlocked({ mirrorState: refreshed, isActive })) {
    return undefined;
  }
  if (!isActive) {
    WatchedBackgroundJobsStore.markPanelSuppressed(scope, job.id);
    return undefined;
  }
  const localId = JobProgressStore.putBackgroundJob(
    undefined,
    helpers.makeJobEntry(options),
  );
  WatchedBackgroundJobsStore.bindLocalId(scope, job.id, localId);
  return localId;
}

function _showConfirmedRead(options: {
  scope: Readonly<JobScope>;
  job: Readonly<BackgroundJob.T>;
}): JobId | undefined {
  const { scope, job } = options;
  const watch = WatchedBackgroundJobsStore.get(scope, job.id);
  const isActive = BackgroundJobPolling.isActive(job);
  const isCancelling = watch?.cancellation.status === "pending";
  const copy = makeProgressCopyFromBackgroundJob({ job, isCancelling });
  const feedback = isActive ? watch?.cancellation.feedback : undefined;
  const localId =
    isActive &&
    watch !== undefined &&
    !isCancelling &&
    !watch.cancellation.awaitingConfirmation &&
    !watch.hasTransientReadFailure
      ? watch.localId
      : undefined;
  const existing =
    localId === undefined ? undefined : JobProgressStore.getJob(localId);
  const onCancel =
    existing !== undefined && "onCancel" in existing
      ? existing.onCancel
      : undefined;
  return _show({ scope, job, copy, feedback, onCancel });
}

function _syncCancelState(options: {
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
}): JobId | undefined {
  const ctx = BackgroundJobProgressMirrorHelpers.getActiveEntryContext(options);
  if (ctx === undefined) {
    return undefined;
  }
  const copy = makeProgressCopyFromBackgroundJob({
    job: ctx.lastRow,
    isCancelling: ctx.cancellation.status === "pending",
  });
  const entry = BackgroundJobProgressMirrorHelpers.makeJobEntry({
    scope: options.scope,
    job: ctx.lastRow,
    copy,
    feedback: ctx.cancellation.feedback,
  });
  return JobProgressStore.putBackgroundJob(ctx.localId, entry);
}

function _syncTransientActionStrip(options: {
  scope: Readonly<JobScope>;
  ctx: ActiveMirrorEntryContext;
  copy: ReturnType<typeof makeProgressCopyFromBackgroundJob>;
}): JobId {
  const { scope, ctx, copy } = options;
  if (
    ctx.existing.status === "done" ||
    ctx.existing.status === "error" ||
    ctx.existing.onCancel === undefined
  ) {
    return ctx.localId;
  }
  const entry = BackgroundJobProgressMirrorHelpers.makeJobEntry({
    scope,
    job: ctx.lastRow,
    copy,
    feedback: ctx.existing.background?.feedback,
  });
  return JobProgressStore.putBackgroundJob(ctx.localId, entry);
}

function _syncCancelAction(options: {
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
  onCancel: (() => void) | undefined;
}): JobId | undefined {
  const ctx = BackgroundJobProgressMirrorHelpers.getActiveEntryContext(options);
  if (
    ctx === undefined ||
    !BackgroundJobPolling.isActive(ctx.lastRow) ||
    ctx.existing.status === "done" ||
    ctx.existing.status === "error"
  ) {
    return undefined;
  }
  const isCancelling = ctx.cancellation.status === "pending";
  const copy = makeProgressCopyFromBackgroundJob({
    job: ctx.lastRow,
    isCancelling,
  });
  if (ctx.hasTransientReadFailure) {
    return _syncTransientActionStrip({ scope: options.scope, ctx, copy });
  }
  const effectiveOnCancel =
    !isCancelling && !ctx.cancellation.awaitingConfirmation
      ? options.onCancel
      : undefined;
  const { feedback } = ctx.cancellation;
  if (
    ctx.existing.onCancel === effectiveOnCancel &&
    ctx.existing.background?.copy.phase.kind === copy.phase.kind &&
    ctx.existing.background?.feedback === feedback
  ) {
    return ctx.localId;
  }
  const entry = BackgroundJobProgressMirrorHelpers.makeJobEntry({
    scope: options.scope,
    job: ctx.lastRow,
    copy,
    feedback,
    onCancel: effectiveOnCancel,
  });
  return JobProgressStore.putBackgroundJob(ctx.localId, entry);
}

function _detachCancelAction(options: {
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
  expectedOnCancel: (() => void) | undefined;
}): JobId | undefined {
  const { scope, jobId, expectedOnCancel } = options;
  if (expectedOnCancel === undefined) {
    return undefined;
  }
  const ctx = BackgroundJobProgressMirrorHelpers.getActiveEntryContext({
    scope,
    jobId,
  });
  if (
    ctx === undefined ||
    ctx.existing.status === "done" ||
    ctx.existing.status === "error"
  ) {
    return undefined;
  }
  if (ctx.existing.onCancel !== expectedOnCancel) {
    return ctx.localId;
  }
  return _syncCancelAction({ scope, jobId, onCancel: undefined });
}

function _showTransientFailure(
  lease: Readonly<WatchedJobLease>,
): JobId | undefined {
  const helpers = BackgroundJobProgressMirrorHelpers;
  const target = helpers.getTransientFailureTarget(lease);
  if (target === undefined) {
    return undefined;
  }
  const copy = makeProgressCopyFromBackgroundJob({
    job: target.lastRow,
    isCancelling: target.isCancelling,
  });
  const feedback = isNavigatorOnline() ? "refresh" : "offline";
  const entry = helpers.makeJobEntry({
    scope: lease.scope,
    job: target.lastRow,
    copy,
    feedback,
  });
  return JobProgressStore.putBackgroundJob(target.localId, entry);
}

function _forget(scope: Readonly<JobScope>, id: BackgroundJob.Id): void {
  const ownedLocalId = WatchedBackgroundJobsStore.detachLocalId(scope, id);
  if (ownedLocalId !== undefined) {
    JobProgressStore.finishJob(ownedLocalId);
  }
}

/**
 * Projects scoped server background job state into a single owned entry in
 * `JobProgressStore` while respecting retirement, dismissal, and terminal-first
 * suppression rules in `WatchedBackgroundJobsStore`.
 *
 * Used by `useBackgroundJob`, `BackgroundJobReadExecHelpers`, and
 * `BackgroundJobCancelHelpers` to keep at most one floating progress indicator
 * per `(scope, remoteId)`.
 */
export const BackgroundJobProgressMirror = {
  /** Upserts one owned panel entry for `(scope, job.id)` and returns its ID. */
  show: _show,
  /** Projects one confirmed read into the panel using derived copy. */
  showConfirmedRead: _showConfirmedRead,
  /** Projects pending or settled cancellation state into the active entry. */
  syncCancelState: _syncCancelState,
  /** Attaches or strips the active owner's cancel callback without stomping. */
  syncCancelAction: _syncCancelAction,
  /** Detaches a stale owner's cancel callback when still attached to entry. */
  detachCancelAction: _detachCancelAction,
  /** Keeps active progress with offline/refresh feedback and no actions. */
  showTransientFailure: _showTransientFailure,
  /** Removes only the panel entry owned by `(scope, id)`, if one exists. */
  forget: _forget,
};
