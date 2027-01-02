import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { useBackgroundJobSessionSubscription } from "@/hooks/jobs/useBackgroundJobSessionSubscription/useBackgroundJobSessionSubscription";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import { invalidateLocatedDatasetQueries } from "@/views/DataManagerApp/FindLocationsModal/invalidateLocatedDatasetQueries/invalidateLocatedDatasetQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryClient } from "@tanstack/react-query";

type Props = Readonly<{
  jobId: BackgroundJob.Id;
  onFinished: () => void;
}>;

type FinishedRun = Readonly<{
  datasetId: Dataset.Id | undefined;
  workspaceId: Workspace.Id | undefined;
}>;

const NOT_FINISHED: FinishedRun = {
  datasetId: undefined,
  workspaceId: undefined,
};

const FINISHED_STATUSES: readonly BackgroundJob.Status[] = [
  "succeeded",
  "failed",
  "cancelled",
];

/**
 * What a finished run found locations for. A job that is merely not active may
 * be unread, missing or denied, so only a confirmed outcome counts.
 */
function _getFinishedRun(
  options: Readonly<{
    job: BackgroundJob.T | undefined;
    jobId: BackgroundJob.Id;
  }>,
): FinishedRun {
  const { job, jobId } = options;
  const { normalizeJobId } = WatchedBackgroundJobsStoreScopeHelpers;
  const isFinishedRun =
    job !== undefined &&
    normalizeJobId(job.id) === normalizeJobId(jobId) &&
    job.jobType === "geocode_dataset" &&
    FINISHED_STATUSES.includes(job.status);
  return isFinishedRun
    ? { datasetId: job.datasetId, workspaceId: job.workspaceId }
    : NOT_FINISHED;
}

/** The finished run to read again, and what to call once it is read. */
type RefreshOptions = Readonly<{
  queryClient: QueryClient;
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  jobId: BackgroundJob.Id;
  ticket: JobTicket;
  onReport: () => void;
}>;

/**
 * Reads the run's dataset again, then calls `onReport` if the session still
 * holds. Returns what stops the report.
 */
function _refreshThenReport(options: RefreshOptions): () => void {
  const { queryClient, datasetId, workspaceId, jobId, ticket, onReport } =
    options;
  let isWatching = true;
  const report = () => {
    if (isWatching && isJobTicketCurrent(ticket)) {
      onReport();
    }
  };
  void invalidateLocatedDatasetQueries(queryClient, {
    datasetId,
    workspaceId,
    ticket,
    jobId,
  }).then(report, () => {
    // What was not read again stays marked stale, so the next view to open
    // reads it. A refresh that an ending session stopped before it marked
    // anything runs again when the session recovers.
  });
  return () => {
    isWatching = false;
  };
}

/**
 * Follows one location-finding run and calls `onFinished` once, when the run
 * succeeded, failed or was cancelled and every view of its dataset shows the
 * locations it found.
 *
 * Render it while a view waits for a run, such as the last step of the find
 * locations flow. It draws nothing. It stays silent when the run or its
 * dataset can no longer be read, and tries a failed refresh again when the
 * session recovers or the watcher is mounted again.
 */
export function FindLocationsRunWatcher({ jobId, onFinished }: Props): null {
  const queryClient = useQueryClient();
  const { job } = useBackgroundJob(jobId);
  const { revision, scope, state } = useBackgroundJobSessionSubscription();
  const { datasetId, workspaceId } = _getFinishedRun({ job, jobId });
  const onFinishedRef = useRef(onFinished);
  const reportedJobIdRef = useRef<BackgroundJob.Id>(undefined);

  useEffect(
    function syncOnFinished() {
      onFinishedRef.current = onFinished;
    },
    [onFinished],
  );

  useEffect(
    function refreshThenReport() {
      if (
        datasetId === undefined ||
        workspaceId === undefined ||
        scope === undefined ||
        state !== "ready" ||
        reportedJobIdRef.current === jobId
      ) {
        return undefined;
      }
      return _refreshThenReport({
        queryClient,
        datasetId,
        workspaceId,
        jobId,
        ticket: { scope, revision },
        onReport: () => {
          reportedJobIdRef.current = jobId;
          onFinishedRef.current();
        },
      });
    },
    [queryClient, jobId, datasetId, workspaceId, scope, revision, state],
  );
  return null;
}
