import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { BackgroundJobProgressCopy } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import type {
  BackgroundJobEntryMeta,
  BackgroundJobFeedback,
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";

/** Input for projecting one scoped background job into `JobProgressStore`. */
export type BackgroundJobProgressMirrorShowOptions = Readonly<{
  scope: Readonly<JobScope>;
  job: Readonly<BackgroundJob.T>;
  copy: BackgroundJobProgressCopy;
  text: Readonly<{ title: string; message: string }>;
  onCancel?: () => void;
  feedback?: BackgroundJobFeedback;
}>;

function _buildJobEntry(
  options: BackgroundJobProgressMirrorShowOptions,
): JobEntry {
  const { scope, job, copy, text, onCancel, feedback } = options;
  const frozenScope = BackgroundJobKeys.scope(scope)[1];
  const background: BackgroundJobEntryMeta = {
    scope: frozenScope,
    jobId: job.id,
    copy,
    ...(feedback === undefined ? {} : { feedback }),
  };

  if (job.status === "failed") {
    return {
      status: "error",
      label: text.title,
      message: text.message,
      background,
    };
  }
  if (job.status === "succeeded" || job.status === "cancelled") {
    return {
      status: "done",
      label: text.title,
      message: text.message,
      background,
    };
  }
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

function _show(
  options: BackgroundJobProgressMirrorShowOptions,
): JobId | undefined {
  const { scope, job } = options;
  const mirrorState = WatchedBackgroundJobsStore.getMirrorState(scope, job.id);
  if (
    mirrorState.retired ||
    mirrorState.dismissed ||
    mirrorState.suppressPanelEntry
  ) {
    return undefined;
  }

  const isActive = BackgroundJobPolling.isActive(job);
  if (mirrorState.localId !== undefined) {
    if (JobProgressStore.getJob(mirrorState.localId) === undefined) {
      WatchedBackgroundJobsStore.pruneDismissed();
      if (!isActive) {
        return undefined;
      }
    } else {
      const entry = _buildJobEntry(options);
      return JobProgressStore.putBackgroundJob(mirrorState.localId, entry);
    }
  }

  const refreshedState = WatchedBackgroundJobsStore.getMirrorState(
    scope,
    job.id,
  );
  if (
    refreshedState.retired ||
    refreshedState.dismissed ||
    refreshedState.suppressPanelEntry
  ) {
    return undefined;
  }
  if (!isActive && !refreshedState.hasBeenActive) {
    WatchedBackgroundJobsStore.markPanelSuppressed(scope, job.id);
    return undefined;
  }

  const entry = _buildJobEntry(options);
  const localId = JobProgressStore.putBackgroundJob(undefined, entry);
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
