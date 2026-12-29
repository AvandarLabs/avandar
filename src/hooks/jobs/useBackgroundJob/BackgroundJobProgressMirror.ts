import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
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
import type { WatchedJobMirrorState } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";

/** Input for projecting one scoped background job into `JobProgressStore`. */
export type BackgroundJobProgressMirrorShowOptions = Readonly<{
  scope: Readonly<JobScope>;
  job: Readonly<BackgroundJob.T>;
  copy: BackgroundJobProgressCopy;
  text: Readonly<{ title: string; message: string }>;
  onCancel?: () => void;
  feedback?: BackgroundJobFeedback;
}>;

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
  const { scope, job, copy, text, onCancel, feedback } = options;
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
  if (!isActive && !refreshed.hasBeenActive) {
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
  /** Removes only the panel entry owned by `(scope, id)`, if one exists. */
  forget: _forget,
};
