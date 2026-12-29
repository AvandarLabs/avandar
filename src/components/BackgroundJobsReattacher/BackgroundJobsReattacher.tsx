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

type ReadyTicketFields = Readonly<{
  platform: JobScope["platform"] | undefined;
  userId: string | undefined;
  generation: number | undefined;
  mainGeneration: number | undefined;
  revision: number | undefined;
}>;

const EMPTY_IDS: readonly BackgroundJob.Id[] = Object.freeze([]);
const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;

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

function _extractTicketFields(options: {
  session: JobSessionSnapshot;
  liveScope: JobScope | undefined;
}): ReadyTicketFields {
  const { session, liveScope } = options;
  return {
    platform: liveScope?.platform,
    userId: liveScope?.userId,
    generation: liveScope?.generation,
    mainGeneration:
      liveScope?.platform === "desktop" ? liveScope.mainGeneration : undefined,
    revision:
      liveScope !== undefined && session.state === "ready"
        ? session.revision
        : undefined,
  };
}

function _buildReadyTicket(fields: ReadyTicketFields): JobTicket | undefined {
  const { platform, userId, generation, mainGeneration, revision } = fields;
  if (
    platform === undefined ||
    userId === undefined ||
    generation === undefined ||
    revision === undefined
  ) {
    return undefined;
  }
  const rawScope: JobScope =
    platform === "desktop"
      ? {
          platform,
          userId,
          generation,
          mainGeneration: mainGeneration ?? 0,
        }
      : { platform, userId, generation };
  return Object.freeze({
    scope: BackgroundJobKeys.scope(rawScope)[1],
    revision,
  });
}

function _renderWatchers(options: {
  liveScope: JobScope;
  watchedIds: readonly BackgroundJob.Id[];
}): ReactNode {
  const { liveScope, watchedIds } = options;
  const scopeKey =
    WatchedBackgroundJobsStoreScopeHelpers.makeScopeKey(liveScope);
  return (
    <>
      {watchedIds.map((jobId) => {
        const normalizedId =
          WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(jobId);
        return (
          <BackgroundJobWatcher
            key={`${scopeKey}:${normalizedId}`}
            scope={liveScope}
            jobId={jobId}
          />
        );
      })}
    </>
  );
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
  const { platform, userId, generation, mainGeneration, revision } =
    _extractTicketFields({ session, liveScope });
  const readyTicket = useMemo(() => {
    const fields = { platform, userId, generation, mainGeneration, revision };
    return _buildReadyTicket(fields);
  }, [platform, userId, generation, mainGeneration, revision]);

  useEffect(() => {
    if (readyTicket === undefined) {
      return undefined;
    }
    return BackgroundJobsDiscoveryHelpers.attach({
      queryClient,
      ticket: readyTicket,
    });
  }, [queryClient, readyTicket]);

  const watchedIds =
    liveScope === undefined
      ? EMPTY_IDS
      : WatchedBackgroundJobsStore.activeIds(liveScope);
  if (liveScope === undefined || watchedIds.length === 0) {
    return null;
  }
  return _renderWatchers({ liveScope, watchedIds });
}
