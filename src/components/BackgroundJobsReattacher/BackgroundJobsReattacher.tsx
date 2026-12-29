import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobsDiscoveryHelpers } from "@/components/BackgroundJobsReattacher/BackgroundJobsDiscoveryHelpers";
import { BackgroundJobWatcher } from "@/components/BackgroundJobsReattacher/BackgroundJobWatcher";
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
const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;
const scopeHelpers = WatchedBackgroundJobsStoreScopeHelpers;

function _getLiveOwnerScope(
  session: JobSessionSnapshot,
): JobScope | undefined {
  if (
    JobSession.isTransitioning() ||
    session.scope === undefined ||
    (session.state !== "ready" && session.state !== "suspended")
  ) {
    return undefined;
  }
  return BackgroundJobKeys.scope(session.scope)[1];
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
  const session = useSyncExternalStore(JOB_SUB, GET_SESSION, GET_SESSION);
  useSyncExternalStore(WATCH_SUB, WATCH_VER, WATCH_VER);
  const liveScope = _getLiveOwnerScope(session);
  const readyTicket = useMemo(() => {
    return _getReadyTicket(session);
  }, [session]);

  useEffect(() => {
    if (readyTicket === undefined) {
      return undefined;
    }
    return BackgroundJobsDiscoveryHelpers.attach({
      queryClient,
      ticket: readyTicket,
    });
  }, [queryClient, readyTicket]);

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
