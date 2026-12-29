import { useQuery } from "@avandar/query-hooks";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import { BackgroundJobReadHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import { useBackgroundJobReadEffects } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobReadEffects";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

export type { BackgroundJobReadQueryData } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";

const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;

/**
 * Owns the single elected TanStack Query polling observer for one scoped job,
 * schedules wakes, invalidates matching dataset queries on settlement, and
 * exposes `reconcile` for `useBackgroundJob` and `BackgroundJobsReattacher`.
 */
export function useBackgroundJobRead(
  scope: Readonly<JobScope> | undefined,
  id: BackgroundJob.Id | undefined,
  subscriber: string,
): Readonly<{ reconcile: () => void }> {
  const queryClient = useQueryClient();
  const trackingRef = useRef(BackgroundJobReadHelpers.createTracking());
  const session = useSyncExternalStore(JOB_SUB, GET_SESSION, GET_SESSION);
  useSyncExternalStore(WATCH_SUB, WATCH_VER, WATCH_VER);
  const platform = scope?.platform;
  const userId = scope?.userId;
  const gen = scope?.generation;
  const main = scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const normId = id
    ? BackgroundJobReadExecHelpers.normalizeJobId(id)
    : undefined;
  const context = useMemo(() => {
    const scopeInput = { platform, userId, gen, main };
    const input = { scopeInput, id: normId, subscriber, queryClient };
    return BackgroundJobReadHelpers.buildContext(input);
  }, [platform, userId, gen, main, normId, subscriber, queryClient]);
  const state = BackgroundJobReadHelpers.getReadState({
    context,
    sessionRevision: session.revision,
  });
  const queryInput = { state, context, queryClient, trackingRef };
  const [data, , { fetchStatus, refetch }] = useQuery(
    BackgroundJobReadHelpers.buildReadQueryOptions(queryInput),
  );
  const isInitialIdle = data === undefined && fetchStatus === "idle";
  const effectsInput = { context, state, isInitialIdle, trackingRef, refetch };
  useBackgroundJobReadEffects(effectsInput);
  return useMemo(() => {
    return {
      reconcile: () => {
        BackgroundJobReadHelpers.reconcileWatch({ context, refetch });
      },
    };
  }, [context, refetch]);
}
