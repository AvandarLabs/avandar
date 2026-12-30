import { useQuery } from "@avandar/query-hooks";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import { BackgroundJobReadHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import { useBackgroundJobReadEffects } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobReadEffects";
import { useBackgroundJobSessionSubscription } from "@/hooks/jobs/useBackgroundJobSessionSubscription/useBackgroundJobSessionSubscription";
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
import type { QueryClient, QueryObserver } from "@tanstack/react-query";

export type { BackgroundJobReadQueryData } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";

function _findTargetRefetch(options: {
  context: BackgroundJobReadContext;
  watchOwner: string;
  refetch: BackgroundJobRefetch;
  observers: ReadonlyArray<QueryObserver<unknown, unknown>> | undefined;
}): BackgroundJobRefetch | undefined {
  const { context, watchOwner, refetch, observers } = options;
  if (watchOwner === context.subscriber) {
    const isAttached = observers?.some((observer) => {
      return observer.refetch === refetch;
    });
    return isAttached ? refetch : undefined;
  }
  const active = observers?.find((observer) => {
    return observer.options.enabled === true;
  });
  return active?.refetch;
}

type CancelAndRefetchOptions = {
  context: BackgroundJobReadContext;
  queryKey: ReturnType<typeof BackgroundJobKeys.byId>;
  ticket: Readonly<JobTicket>;
  startIncarnation: number;
  refetch: BackgroundJobRefetch;
};

function _cancelAndRefetch(options: Readonly<CancelAndRefetchOptions>): void {
  const { context, queryKey, ticket, startIncarnation, refetch } = options;
  void context.queryClient.cancelQueries({ queryKey, exact: true }).then(() => {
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

function useReadContext(
  options: Readonly<{
    scope: Readonly<JobScope> | undefined;
    id: BackgroundJob.Id | undefined;
    subscriber: string;
    queryClient: QueryClient;
  }>,
): BackgroundJobReadContext | undefined {
  const { scope, id, subscriber, queryClient } = options;
  const platform = scope?.platform;
  const userId = scope?.userId;
  const generation = scope?.generation;
  const mainGeneration =
    scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const normalizedId = id
    ? BackgroundJobReadExecHelpers.normalizeJobId(id)
    : undefined;
  return useMemo(() => {
    const scopeInput = { platform, userId, generation, mainGeneration };
    const input = { scopeInput, id: normalizedId, subscriber, queryClient };
    return BackgroundJobReadHelpers.makeReadContext(input);
  }, [
    platform,
    userId,
    generation,
    mainGeneration,
    normalizedId,
    subscriber,
    queryClient,
  ]);
}

/**
 * Owns the single elected TanStack Query polling observer for one scoped job,
 * schedules wakes, invalidates matching dataset queries on settlement, and
 * exposes `reconcile` for `useBackgroundJob`.
 */
export function useBackgroundJobRead(
  scope: Readonly<JobScope> | undefined,
  id: BackgroundJob.Id | undefined,
  subscriber: string,
): { reconcile: () => void } {
  const queryClient = useQueryClient();
  const trackingRef = useRef(BackgroundJobReadHelpers.createTracking());
  const session = useBackgroundJobSessionSubscription();
  const context = useReadContext({ scope, id, subscriber, queryClient });
  const state = BackgroundJobReadHelpers.getReadState({
    context,
    sessionRevision: session.revision,
  });
  const queryInput = { state, context, queryClient, trackingRef };
  const [, , { fetchStatus, refetch }] = useQuery(
    BackgroundJobReadHelpers.makeReadQueryOptions(queryInput),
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
