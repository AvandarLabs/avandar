import { useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

type StartedLocationsRun = Readonly<{
  /** The run whose locations the dataset's page does not show yet. */
  jobId: BackgroundJob.Id | undefined;

  /**
   * Follows a run. Pass it to the window that starts one. It belongs to the
   * session of the render it came from, and does nothing in a later one.
   */
  onRunStarted: (jobId: BackgroundJob.Id) => void;
  onRunFinished: (jobId: BackgroundJob.Id) => void;
}>;

/** The session of the signed-in person, also while it is offline. */
function _getLiveScope(): JobScope | undefined {
  return WatchedBackgroundJobsStoreScopeHelpers.getLiveOwnerScope({
    snapshot: JobSession.getSnapshot(),
    isTransitioning: JobSession.isTransitioning(),
  });
}

function _subscribeToSession(listener: () => void): () => void {
  return JobSession.subscribe(listener, { passive: true });
}

/**
 * Remembers the location-finding run the signed-in person started for a
 * dataset, for the page that shows the dataset. Render
 * `FindLocationsRunWatcher` for `jobId`. Leaving the page and returning goes
 * on with the same run. Signing in again, even as the same person, or losing
 * the dataset in between does not.
 */
export function useStartedLocationsRun(
  datasetId: Dataset.Id,
): StartedLocationsRun {
  const workspaceId = useCurrentWorkspace().id;
  const accessToken = useLocationScopeToken({ datasetId, workspaceId });
  const scope = useSyncExternalStore(_subscribeToSession, _getLiveScope);
  const owner =
    scope === undefined || accessToken === undefined
      ? undefined
      : { scope, datasetId, accessToken };
  const jobId = useSyncExternalStore(StartedLocationsRunStore.subscribe, () => {
    return owner === undefined
      ? undefined
      : StartedLocationsRunStore.getJobId(owner);
  });
  return {
    jobId,
    onRunStarted: (startedJobId) => {
      // This is called from a window that can outlive the session it was
      // opened in. The access token tells sessions apart even when the window
      // opened before the job session was ready.
      const liveScope = _getLiveScope();
      if (
        accessToken !== undefined &&
        liveScope !== undefined &&
        LocationReadScopeGuard.getToken({ datasetId, workspaceId }) ===
          accessToken &&
        (scope === undefined ||
          WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
            first: scope,
            second: liveScope,
          }))
      ) {
        StartedLocationsRunStore.follow({
          scope: liveScope,
          datasetId,
          accessToken,
          jobId: startedJobId,
        });
      }
    },
    onRunFinished: (finishedJobId) => {
      if (owner !== undefined) {
        StartedLocationsRunStore.unfollow({ ...owner, jobId: finishedJobId });
      }
    },
  };
}
