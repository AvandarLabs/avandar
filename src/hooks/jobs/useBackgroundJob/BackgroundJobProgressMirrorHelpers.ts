import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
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
  WatchedBackgroundJob,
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

/** Live active watch and panel entry lookup result for mirror sync helpers. */
export type ActiveMirrorEntryContext = Readonly<{
  localId: JobId;
  lastRow: BackgroundJob.T;
  hasTransientReadFailure: boolean;
  cancellation: WatchedBackgroundJob["cancellation"];
  existing: JobEntry;
}>;

type ActiveEntryInput = Readonly<{
  job: Readonly<BackgroundJob.T>;
  copy: BackgroundJobProgressCopy;
  text: Readonly<{ title: string; message: string }>;
  onCancel?: () => void;
  background: BackgroundJobEntryMeta;
}>;

function _isNavigatorOffline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine === false;
}

function _buildActiveJobEntry(options: ActiveEntryInput): JobEntry {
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
    return {
      status: job.status === "failed" ? "error" : "done",
      label: text.title,
      message: text.message,
      background,
    };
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

function _getActiveEntryContext(options: {
  scope: Readonly<JobScope>;
  jobId: BackgroundJob.Id;
}): ActiveMirrorEntryContext | undefined {
  const { scope, jobId } = options;
  if (
    !WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(scope)
  ) {
    return undefined;
  }
  const watch = WatchedBackgroundJobsStore.get(scope, jobId);
  if (
    watch === undefined ||
    watch.status !== "active" ||
    watch.lastRow === undefined ||
    watch.localId === undefined
  ) {
    return undefined;
  }
  const existing = JobProgressStore.getJob(watch.localId);
  if (existing === undefined) {
    WatchedBackgroundJobsStore.pruneDismissed();
    return undefined;
  }
  return {
    localId: watch.localId,
    lastRow: watch.lastRow,
    hasTransientReadFailure: watch.hasTransientReadFailure,
    cancellation: watch.cancellation,
    existing,
  };
}

function _getTransientFailureTarget(lease: Readonly<WatchedJobLease>):
  | Readonly<{
      localId: JobId;
      lastRow: BackgroundJob.T;
      isCancelling: boolean;
    }>
  | undefined {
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
  return {
    localId: watch.localId,
    lastRow: watch.lastRow,
    isCancelling: watch.cancellation.status === "pending",
  };
}

/**
 * Entry construction, mirror blocking, and active-entry lookup helpers used
 * exclusively by `BackgroundJobProgressMirror`.
 */
export const BackgroundJobProgressMirrorHelpers = {
  /** Reports whether `navigator.onLine` is explicitly `false`. */
  isNavigatorOffline: _isNavigatorOffline,
  /** Builds a `JobProgressStore` entry from a scoped job row and copy. */
  buildJobEntry: _buildJobEntry,
  /** Reports whether retirement, dismissal, or settlement blocks projection. */
  isMirrorBlocked: _isMirrorBlocked,
  /** Returns the active watch and live panel entry for `(scope, jobId)`. */
  getActiveEntryContext: _getActiveEntryContext,
  /** Returns the verified panel target for a transient read failure lease. */
  getTransientFailureTarget: _getTransientFailureTarget,
};
