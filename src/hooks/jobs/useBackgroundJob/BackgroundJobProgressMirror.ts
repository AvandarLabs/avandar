import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { BackgroundJobProgressCopy } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import type {
  BackgroundJobEntryMeta,
  BackgroundJobFeedback,
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type {
  WatchedJobLease,
  WatchedJobMirrorState,
} from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";

const EMPTY_FALLBACK_TEXT = Object.freeze({ title: "", message: "" });

/** Input for projecting one scoped background job into `JobProgressStore`. */
export type BackgroundJobProgressMirrorShowOptions = Readonly<{
  scope: Readonly<JobScope>;
  job: Readonly<BackgroundJob.T>;
  copy: BackgroundJobProgressCopy;
  text?: Readonly<{ title: string; message: string }>;
  onCancel?: () => void;
  feedback?: BackgroundJobFeedback;
}>;

function _isNavigatorOffline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine === false;
}

function _buildTerminalJobEntry(options: {
  status: "failed" | "succeeded" | "cancelled";
  text: Readonly<{ title: string; message: string }>;
  background: BackgroundJobEntryMeta;
}): JobEntry {
  const { status, text, background } = options;
  return {
    status: status === "failed" ? "error" : "done",
    label: text.title,
    message: text.message,
    background,
  };
}

type ActiveEntryOptions = Readonly<{
  job: Readonly<BackgroundJob.T>;
  copy: BackgroundJobProgressCopy;
  text: Readonly<{ title: string; message: string }>;
  onCancel?: () => void;
  background: BackgroundJobEntryMeta;
}>;

function _buildActiveJobEntry(options: ActiveEntryOptions): JobEntry {
  const { job, copy, text, onCancel, background } = options;
  const activeCancel =
    copy.phase.kind === "cancelling" || onCancel === undefined
      ? {}
      : { onCancel };
  if (job.status === "running" && copy.phase.kind === "running") {
    return {
      status: "determinate",
      label: text.title,
      current: copy.phase.current,
      total: copy.phase.total,
      detail: text.message,
      ...activeCancel,
      background,
    };
  }
  return {
    status: "indeterminate",
    label: text.title,
    detail: text.message,
    ...activeCancel,
    background,
  };
}

function _buildJobEntry(
  options: BackgroundJobProgressMirrorShowOptions,
): JobEntry {
  const { scope, job, copy, onCancel, feedback } = options;
  const text = options.text ?? EMPTY_FALLBACK_TEXT;
  const background: BackgroundJobEntryMeta = {
    scope: BackgroundJobKeys.scope(scope)[1],
    jobId: job.id,
    copy,
    ...(feedback === undefined ? {} : { feedback }),
  };
  if (
    job.status === "failed" ||
    job.status === "succeeded" ||
    job.status === "cancelled"
  ) {
    return _buildTerminalJobEntry({ status: job.status, text, background });
  }
  return _buildActiveJobEntry({ job, copy, text, onCancel, background });
}

function _isMirrorBlocked(options: {
  mirrorState: WatchedJobMirrorState;
  isActive: boolean;
}): boolean {
  const { mirrorState, isActive } = options;
  return (
    mirrorState.retired ||
    mirrorState.dismissed ||
    mirrorState.suppressPanelEntry ||
    (isActive && mirrorState.settled)
  );
}

function _show(
  options: BackgroundJobProgressMirrorShowOptions,
): JobId | undefined {
  const { scope, job } = options;
  if (
    !WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(scope)
  ) {
    return undefined;
  }
  const isActive = BackgroundJobPolling.isActive(job);
  const initialState = WatchedBackgroundJobsStore.getMirrorState(scope, job.id);
  if (_isMirrorBlocked({ mirrorState: initialState, isActive })) {
    return undefined;
  }

  if (initialState.localId !== undefined) {
    if (JobProgressStore.getJob(initialState.localId) !== undefined) {
      return JobProgressStore.putBackgroundJob(
        initialState.localId,
        _buildJobEntry(options),
      );
    }
    WatchedBackgroundJobsStore.pruneDismissed();
    if (!isActive) {
      return undefined;
    }
  }

  const refreshed = WatchedBackgroundJobsStore.getMirrorState(scope, job.id);
  if (_isMirrorBlocked({ mirrorState: refreshed, isActive })) {
    return undefined;
  }
  if (!isActive) {
    WatchedBackgroundJobsStore.markPanelSuppressed(scope, job.id);
    return undefined;
  }

  const localId = JobProgressStore.putBackgroundJob(
    undefined,
    _buildJobEntry(options),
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
  const copy = makeProgressCopyFromBackgroundJob({
    job,
    isCancelling: watch?.cancellation.status === "pending",
  });
  return _show({ scope, job, copy });
}

function _showTransientFailure(
  lease: Readonly<WatchedJobLease>,
): JobId | undefined {
  const snap = JobSession.getSnapshot();
  if (
    JobSession.isTransitioning() ||
    snap.state !== "ready" ||
    !JobSession.isCurrent(lease.scope, lease.revision)
  ) {
    return undefined;
  }
  const watch = WatchedBackgroundJobsStore.get(lease.scope, lease.remoteId);
  const liveLease = watch?.currentLease;
  if (
    watch === undefined ||
    watch.status !== "active" ||
    watch.lastRow === undefined ||
    watch.localId === undefined ||
    liveLease === undefined ||
    !WatchedBackgroundJobsStoreScopeHelpers.isSameLease({
      first: liveLease,
      second: lease,
    })
  ) {
    return undefined;
  }
  if (JobProgressStore.getJob(watch.localId) === undefined) {
    WatchedBackgroundJobsStore.pruneDismissed();
    return undefined;
  }
  const copy = makeProgressCopyFromBackgroundJob({
    job: watch.lastRow,
    isCancelling: watch.cancellation.status === "pending",
  });
  const feedback: BackgroundJobFeedback = _isNavigatorOffline()
    ? "offline"
    : "refresh";
  return JobProgressStore.putBackgroundJob(
    watch.localId,
    _buildJobEntry({ scope: lease.scope, job: watch.lastRow, copy, feedback }),
  );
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
 * Used by `useBackgroundJob` and background job lifecycle tests to keep at most
 * one floating progress indicator per `(scope, remoteId)`.
 */
export const BackgroundJobProgressMirror = {
  /** Upserts one owned panel entry for `(scope, job.id)` and returns its ID. */
  show: _show,
  /** Projects one confirmed read into the panel using derived copy. */
  showConfirmedRead: _showConfirmedRead,
  /** Keeps last active progress with refresh feedback and no active actions. */
  showTransientFailure: _showTransientFailure,
  /** Removes only the panel entry owned by `(scope, id)`, if one exists. */
  forget: _forget,
};
