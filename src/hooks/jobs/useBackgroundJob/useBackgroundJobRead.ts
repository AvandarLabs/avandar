import { useQuery } from "@avandar/query-hooks";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import { BackgroundJobReadHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import { useBackgroundJobReadEffects } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobReadEffects";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  BackgroundJobReadContext,
  BackgroundJobRefetch,
} from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import type { QueryObserver } from "@tanstack/react-query";

export type { BackgroundJobReadQueryData } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";

const JOB_SUB = JobSession.subscribe;
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;

function _findTargetRefetch(options: {
  context: BackgroundJobReadContext;
  watchOwner: string;
  refetch: BackgroundJobRefetch;
  observers: ReadonlyArray<QueryObserver<unknown, unknown>> | undefined;
}): BackgroundJobRefetch | undefined {
  const { context, watchOwner, refetch, observers } = options;
  if (watchOwner === context.subscriber) {
    const isAttached = observers?.some((obs) => {
      return obs.refetch === refetch;
    });
    return isAttached ? refetch : undefined;
  }
  const active = observers?.find((obs) => {
    return obs.options.enabled === true;
  });
  return active?.refetch;
}

type CancelAndRefetchOptions = Readonly<{
  context: BackgroundJobReadContext;
  queryKey: ReturnType<typeof BackgroundJobKeys.byId>;
  ticket: Readonly<JobTicket>;
  startIncarnation: number;
  refetch: BackgroundJobRefetch;
}>;

function _cancelAndRefetch(options: CancelAndRefetchOptions): void {
  const { context, queryKey, ticket, startIncarnation, refetch } = options;
  void context.queryClient
    .cancelQueries({ queryKey, exact: true })
    .then(() => {
      const currentWatch = WatchedBackgroundJobsStore.get(
        context.scope,
        context.id,
      );
      if (
        !BackgroundJobReadExecHelpers.isTicketCurrent(ticket) ||
        currentWatch?.status !== "active" ||
        currentWatch.incarnation !== startIncarnation ||
        currentWatch.owner === undefined
      ) {
        return;
      }
      const latestObservers = context.queryClient
        .getQueryCache()
        .find({ queryKey, exact: true })?.observers;
      const latestRefetch = _findTargetRefetch({
        context,
        watchOwner: currentWatch.owner,
        refetch,
        observers: latestObservers,
      });
      void latestRefetch?.({ cancelRefetch: true });
    });
}

function _reconcileWatch(options: {
  context: BackgroundJobReadContext | undefined;
  refetch: BackgroundJobRefetch;
}): void {
  const { context, refetch } = options;
  const ticket = context
    ? BackgroundJobReadExecHelpers.captureReadyTicket(context.scope)
    : undefined;
  const watch =
    context && ticket
      ? WatchedBackgroundJobsStore.get(context.scope, context.id)
      : undefined;
  if (!context || !ticket || watch?.status !== "active" || !watch.owner) {
    return;
  }
  const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
  const query = context.queryClient
    .getQueryCache()
    .find({ queryKey, exact: true });
  const targetRefetch = _findTargetRefetch({
    context,
    watchOwner: watch.owner,
    refetch,
    observers: query?.observers,
  });
  if (targetRefetch === undefined) {
    return;
  }
  if (query?.state.fetchStatus !== "fetching") {
    void targetRefetch({ cancelRefetch: true });
    return;
  }
  _cancelAndRefetch({
    context,
    queryKey,
    ticket,
    startIncarnation: watch.incarnation,
    refetch,
  });
}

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
  const [, , { fetchStatus, refetch }] = useQuery(
    BackgroundJobReadHelpers.buildReadQueryOptions(queryInput),
  );
  const isIdle = fetchStatus === "idle";
  const effectsInput = { context, state, isIdle, trackingRef, refetch };
  useBackgroundJobReadEffects(effectsInput);
  return useMemo(() => {
    return {
      reconcile: () => {
        _reconcileWatch({ context, refetch });
      },
    };
  }, [context, refetch]);
}
