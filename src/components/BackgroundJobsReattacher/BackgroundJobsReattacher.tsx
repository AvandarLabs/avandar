import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobsDiscoveryHelpers } from "@/components/BackgroundJobsReattacher/BackgroundJobsDiscoveryHelpers";
import { BackgroundJobWatcher } from "@/components/BackgroundJobsReattacher/BackgroundJobWatcher";
import { useBackgroundJobSessionSubscription } from "@/hooks/jobs/useBackgroundJobSessionSubscription/useBackgroundJobSessionSubscription";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobSessionSnapshot,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { ReactNode } from "react";

const EMPTY_IDS: readonly BackgroundJob.Id[] = Object.freeze([]);
const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;

function _getLiveOwnerScope(session: JobSessionSnapshot): JobScope | undefined {
  const ownerScope = scopeHelpers.getLiveOwnerScope({
    snapshot: session,
    isTransitioning: JobSession.isTransitioning(),
  });
  return ownerScope === undefined
    ? undefined
    : BackgroundJobKeys.scope(ownerScope)[1];
}

function _getReadyTicket(session: JobSessionSnapshot): JobTicket | undefined {
  if (
    JobSession.isTransitioning() ||
    session.state !== "ready" ||
    session.scope === undefined
  ) {
    return undefined;
  }
  return Object.freeze({
    scope: BackgroundJobKeys.scope(session.scope)[1],
    revision: session.revision,
  });
}

/**
 * Discovers unfinished creator-owned background jobs once per ready
 * `JobSession` mount or recovery and mounts one `BackgroundJobWatcher` per
 * active watch in the current scope so runs keep polling across route changes
 * and cold reloads without duplicating `JobProgressPanel`.
 *
 * Mounted once beside `JobProgressPanel` inside `AppShellContent`.
 */
export function BackgroundJobsReattacher(): ReactNode {
  const queryClient = useQueryClient();
  const session = useBackgroundJobSessionSubscription();
  const liveScope = _getLiveOwnerScope(session);
  const readyTicket = useMemo(() => {
    return _getReadyTicket(session);
  }, [session]);

  useEffect(
    function attachUnfinishedJobDiscovery() {
      if (readyTicket === undefined) {
        return undefined;
      }
      return BackgroundJobsDiscoveryHelpers.attach({
        queryClient,
        ticket: readyTicket,
      });
    },
    [queryClient, readyTicket],
  );

  const watchedIds = liveScope
    ? WatchedBackgroundJobsStore.activeIds(liveScope)
    : EMPTY_IDS;
  if (liveScope === undefined || watchedIds.length === 0) {
    return null;
  }
  const scopeKey = scopeHelpers.makeScopeKey(liveScope);
  return (
    <>
      {watchedIds.map((jobId) => {
        const idKey = scopeHelpers.normalizeJobId(jobId);
        return (
          <BackgroundJobWatcher
            key={`${scopeKey}:${idKey}`}
            scope={liveScope}
            jobId={jobId}
          />
        );
      })}
    </>
  );
}
