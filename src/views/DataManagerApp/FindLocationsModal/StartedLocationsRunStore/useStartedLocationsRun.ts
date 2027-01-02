import { useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { useLocationScopeToken } from "@/hooks/datasets/useLocationScopeToken/useLocationScopeToken";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { isJobTicketCurrent } from "@/lib/jobs/isJobTicketCurrent";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import { StartedLocationsRunStore } from "@/views/DataManagerApp/FindLocationsModal/StartedLocationsRunStore/StartedLocationsRunStore";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  LocationsRunOwner,
  OnLocationsRunStarted,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type StartedLocationsRun = Readonly<{
  /** The run whose locations the dataset's page does not show yet. */
  jobId: BackgroundJob.Id | undefined;

  /**
   * Follows a run. Pass it to the window that starts one. A run reported with
   * its owner is followed only while that owner's session and access are live,
   * even if this came from the render of an earlier session. A run reported
   * without one belongs to the session of the render this came from, and is
   * ignored in a later one.
   */
  onRunStarted: OnLocationsRunStarted;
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

/** Who a run is followed for. */
type RunOwner = Parameters<typeof StartedLocationsRunStore.getJobId>[0];

/** The dataset a page shows, and what its render was signed in with. */
type PageSession = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  accessToken: string | undefined;
  scope: JobScope | undefined;
};

/** Who the page follows a run for when a window says whose run it is. */
function _getReportedOwner(
  options: Readonly<{
    page: Readonly<PageSession>;
    reported: LocationsRunOwner;
  }>,
): RunOwner | undefined {
  const { page, reported } = options;
  const { accessToken, datasetId, ticket, workspaceId } = reported;
  const isLive =
    datasetId === page.datasetId &&
    workspaceId === page.workspaceId &&
    isJobTicketCurrent(ticket) &&
    LocationReadScopeGuard.getToken({ datasetId, workspaceId }) === accessToken;
  return isLive ? { scope: ticket.scope, datasetId, accessToken } : undefined;
}

/** Who the page follows a run for when nothing says whose run it is. */
function _getRenderOwner(page: Readonly<PageSession>): RunOwner | undefined {
  // This is called from a window that can outlive the session it was opened
  // in. The access token tells sessions apart even when the window opened
  // before the job session was ready.
  const { accessToken, datasetId, scope, workspaceId } = page;
  const liveScope = _getLiveScope();
  const isLive =
    liveScope !== undefined &&
    LocationReadScopeGuard.getToken({ datasetId, workspaceId }) ===
      accessToken &&
    (scope === undefined ||
      WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
        first: scope,
        second: liveScope,
      }));
  return isLive && accessToken !== undefined
    ? { scope: liveScope, datasetId, accessToken }
    : undefined;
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
    onRunStarted: (startedJobId, reported) => {
      const page = { datasetId, workspaceId, accessToken, scope };
      const runOwner =
        reported === undefined
          ? _getRenderOwner(page)
          : _getReportedOwner({ page, reported });
      if (runOwner !== undefined) {
        StartedLocationsRunStore.follow({ ...runOwner, jobId: startedJobId });
      }
    },
    onRunFinished: (finishedJobId) => {
      if (owner !== undefined) {
        StartedLocationsRunStore.unfollow({ ...owner, jobId: finishedJobId });
      }
    },
  };
}
