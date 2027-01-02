import { useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

type StartedLocationsRun = Readonly<{
  /** The run whose locations the dataset's page does not show yet. */
  jobId: BackgroundJob.Id | undefined;
  onRunStarted: (jobId: BackgroundJob.Id) => void;
  onRunFinished: (jobId: BackgroundJob.Id) => void;
}>;

function _getSignedInUserId(): string | undefined {
  return JobSession.getSnapshot().scope?.userId;
}

function _subscribeToSession(listener: () => void): () => void {
  return JobSession.subscribe(listener, { passive: true });
}

/**
 * Remembers the location-finding run the signed-in person started for a
 * dataset, for the page that shows the dataset. Render
 * `FindLocationsRunWatcher` for `jobId`. Leaving the page and returning goes
 * on with the same run, and another person never sees it.
 */
export function useStartedLocationsRun(
  datasetId: Dataset.Id,
): StartedLocationsRun {
  const userId = useSyncExternalStore(_subscribeToSession, _getSignedInUserId);
  const jobId = useSyncExternalStore(StartedLocationsRunStore.subscribe, () => {
    return userId === undefined
      ? undefined
      : StartedLocationsRunStore.getJobId({ datasetId, userId });
  });
  return {
    jobId,
    onRunStarted: (startedJobId) => {
      // Not the person of the last render: this is called from a window that
      // can outlive it.
      const starterId = _getSignedInUserId();
      if (starterId !== undefined) {
        StartedLocationsRunStore.follow({
          datasetId,
          userId: starterId,
          jobId: startedJobId,
        });
      }
    },
    onRunFinished: (finishedJobId) => {
      if (userId !== undefined) {
        StartedLocationsRunStore.unfollow({
          datasetId,
          userId,
          jobId: finishedJobId,
        });
      }
    },
  };
}
