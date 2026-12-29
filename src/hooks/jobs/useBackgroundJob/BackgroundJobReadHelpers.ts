import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobReadExecHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import {
  BACKGROUND_JOB_POLL_INTERVAL_MS,
  BackgroundJobPolling,
} from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  BackgroundJobReadContext,
  BackgroundJobReadQueryData,
  BackgroundJobReadTracking,
} from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";
import type { UseQueryOptions } from "@avandar/query-hooks";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

export type {
  BackgroundJobReadContext,
  BackgroundJobReadQueryData,
  BackgroundJobReadTracking,
} from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadExecHelpers";

const IDLE_KEY = Object.freeze(["BackgroundJobClient", "idle"] as const);

/** TanStack Query key union used by `useBackgroundJobRead`. */
export type BackgroundJobReadQueryKey =
  | ReturnType<typeof BackgroundJobKeys.byId>
  | typeof IDLE_KEY;

/** Derived ownership, revocation, and supersession state for one render. */
export type BackgroundJobReadState = Readonly<{
  enabled: boolean;
  scopeAllowed: boolean;
  activeToken: string | undefined;
}>;

/** Refetch callback shape returned by TanStack Query's `useQuery`. */
export type BackgroundJobRefetch = (
  options?: Readonly<{ cancelRefetch?: boolean }>,
) => Promise<unknown>;

type ScopeInput = Readonly<{
  platform: JobScope["platform"] | undefined;
  userId: string | undefined;
  gen: number | undefined;
  main: number | undefined;
}>;

type RecoverInitialIdleOptions = Readonly<{
  context: BackgroundJobReadContext | undefined;
  activeToken: string | undefined;
  isInitialIdle: boolean;
  trackingRef: RefObject<BackgroundJobReadTracking>;
  refetch: BackgroundJobRefetch;
}>;

function _normalizeScope(input: ScopeInput): JobScope | undefined {
  const { platform, userId, gen, main } = input;
  if (!platform || userId === undefined || gen === undefined) {
    return undefined;
  }
  return BackgroundJobKeys.scope(
    platform === "desktop"
      ? { platform, userId, generation: gen, mainGeneration: main ?? 0 }
      : { platform, userId, generation: gen },
  )[1];
}

function _buildContext(options: {
  scopeInput: ScopeInput;
  id: BackgroundJob.Id | undefined;
  subscriber: string;
  queryClient: QueryClient;
}): BackgroundJobReadContext | undefined {
  const normScope = _normalizeScope(options.scopeInput);
  if (!normScope || options.id === undefined) {
    return undefined;
  }
  return {
    scope: normScope,
    id: BackgroundJobReadExecHelpers.normalizeJobId(options.id),
    subscriber: options.subscriber,
    queryClient: options.queryClient,
  };
}

function _getReadState(options: {
  context: BackgroundJobReadContext | undefined;
  sessionRevision: number;
}): BackgroundJobReadState {
  const { context, sessionRevision } = options;
  const scopeAllowed =
    context !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(
      context.scope,
    );
  const enabled = BackgroundJobReadExecHelpers.isActiveOwner(context);
  const incarnation =
    enabled && context
      ? WatchedBackgroundJobsStore.get(context.scope, context.id)?.incarnation
      : undefined;
  const activeToken =
    enabled && incarnation !== undefined
      ? `${sessionRevision}:${incarnation}`
      : undefined;
  return { enabled, scopeAllowed, activeToken };
}

function _createTracking(): BackgroundJobReadTracking {
  return {
    signal: undefined,
    attemptedToken: undefined,
    cancelledKey: undefined,
    recoveredToken: undefined,
  };
}

function _getRefetchInterval(options: {
  enabled: boolean;
  context: BackgroundJobReadContext | undefined;
  data: BackgroundJobReadQueryData | undefined;
}): number | false {
  const { enabled, context, data } = options;
  if (
    !enabled ||
    !context ||
    !BackgroundJobReadExecHelpers.isActiveOwner(context)
  ) {
    return false;
  }
  if (data === undefined) {
    return BACKGROUND_JOB_POLL_INTERVAL_MS;
  }
  if (data.kind === "confirmed") {
    return BackgroundJobPolling.getPollInterval(data.row ?? undefined);
  }
  return BACKGROUND_JOB_POLL_INTERVAL_MS;
}

function _runScopedOrIdleRead(options: {
  scopedContext: BackgroundJobReadContext | undefined;
  queryClient: QueryClient;
  signal: AbortSignal;
  trackingRef: RefObject<BackgroundJobReadTracking>;
}): Promise<BackgroundJobReadQueryData> {
  const { scopedContext, queryClient, signal, trackingRef } = options;
  if (scopedContext) {
    return BackgroundJobReadExecHelpers.executeScopedRead({
      ...scopedContext,
      signal,
      trackingRef,
    });
  }
  if (!signal.aborted) {
    void queryClient.cancelQueries({ queryKey: IDLE_KEY, exact: true });
  }
  return Promise.resolve({ kind: "transient", sequence: 0 });
}

function _buildReadQueryOptions(options: {
  state: BackgroundJobReadState;
  context: BackgroundJobReadContext | undefined;
  queryClient: QueryClient;
  trackingRef: RefObject<BackgroundJobReadTracking>;
}): UseQueryOptions<
  BackgroundJobReadQueryData,
  BackgroundJobReadQueryData,
  BackgroundJobReadQueryKey
> {
  const { state, context, queryClient, trackingRef } = options;
  const scopedContext =
    context !== undefined && state.scopeAllowed ? context : undefined;
  const { enabled } = state;
  return {
    queryKey: scopedContext
      ? BackgroundJobKeys.byId(scopedContext.scope, scopedContext.id)
      : IDLE_KEY,
    queryFn: ({ signal }) => {
      const input = { scopedContext, queryClient, signal, trackingRef };
      return _runScopedOrIdleRead(input);
    },
    enabled,
    meta: BACKGROUND_JOB_QUERY_META,
    retry: false,
    staleTime: 0,
    refetchInterval: ({ state: { data } }) => {
      return _getRefetchInterval({ enabled, context: scopedContext, data });
    },
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    usePreviousDataAsPlaceholder: false,
    networkMode: "always",
  };
}

function _syncActiveRead(options: {
  context: BackgroundJobReadContext | undefined;
  activeToken: string | undefined;
  trackingRef: RefObject<BackgroundJobReadTracking>;
  refetch: BackgroundJobRefetch;
}): (() => void) | undefined {
  const { context, activeToken, trackingRef, refetch } = options;
  if (activeToken === undefined || context === undefined) {
    trackingRef.current.cancelledKey = undefined;
    return undefined;
  }
  const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
  const keyHash = JSON.stringify(queryKey);
  const shouldRestart = trackingRef.current.cancelledKey === keyHash;
  trackingRef.current.cancelledKey = undefined;
  if (
    shouldRestart &&
    BackgroundJobReadExecHelpers.isActiveOwner(context) &&
    context.queryClient.getQueryState(queryKey)?.fetchStatus === "idle"
  ) {
    void refetch({ cancelRefetch: false });
  }
  return () => {
    const activeSignal = trackingRef.current.signal;
    trackingRef.current.signal = undefined;
    if (activeSignal !== undefined && !activeSignal.aborted) {
      trackingRef.current.cancelledKey = keyHash;
      void context.queryClient.cancelQueries({ queryKey, exact: true });
    }
    BackgroundJobReadExecHelpers.removeScopeIfRevoked({
      queryClient: context.queryClient,
      scope: context.scope,
    });
  };
}

function _syncRevokedScope(options: {
  context: BackgroundJobReadContext | undefined;
  scopeAllowed: boolean;
}): (() => void) | undefined {
  const { context, scopeAllowed } = options;
  if (context === undefined) {
    return undefined;
  }
  const params = { queryClient: context.queryClient, scope: context.scope };
  if (!scopeAllowed) {
    BackgroundJobReadExecHelpers.removeScopeIfRevoked(params);
    return undefined;
  }
  return () => {
    BackgroundJobReadExecHelpers.removeScopeIfRevoked(params);
  };
}

function _recoverInitialIdle(options: RecoverInitialIdleOptions): void {
  const { context, activeToken, isInitialIdle, trackingRef, refetch } = options;
  if (!isInitialIdle || activeToken === undefined || context === undefined) {
    return;
  }
  if (
    trackingRef.current.attemptedToken === activeToken ||
    trackingRef.current.recoveredToken === activeToken
  ) {
    return;
  }
  const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
  const queryState = context.queryClient.getQueryState(queryKey);
  if (
    !BackgroundJobReadExecHelpers.isActiveOwner(context) ||
    queryState?.data !== undefined ||
    queryState?.fetchStatus !== "idle"
  ) {
    return;
  }
  trackingRef.current.recoveredToken = activeToken;
  void refetch({ cancelRefetch: false });
}

function _reconcileWatch(options: {
  context: BackgroundJobReadContext | undefined;
  refetch: BackgroundJobRefetch;
}): void {
  const { context, refetch } = options;
  const watch =
    context && BackgroundJobReadExecHelpers.captureReadyTicket(context.scope)
      ? WatchedBackgroundJobsStore.get(context.scope, context.id)
      : undefined;
  if (!context || watch?.status !== "active" || watch.owner === undefined) {
    return;
  }
  const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
  const observers = context.queryClient
    .getQueryCache()
    .find({ queryKey, exact: true })?.observers;
  if (watch.owner === context.subscriber) {
    const isAttached = observers?.some((obs) => {
      return obs.refetch === refetch;
    });
    if (isAttached) {
      void refetch({ cancelRefetch: false });
    }
    return;
  }
  const active = observers?.find((obs) => {
    return obs.options.enabled === true;
  });
  void active?.refetch({ cancelRefetch: false });
}

/**
 * Query assembly, active-read supersession sync, revoked-scope cache cleanup,
 * initial-idle handover recovery, and reconcile helpers used exclusively by
 * `useBackgroundJobRead` and `useBackgroundJobReadEffects`.
 */
export const BackgroundJobReadHelpers = {
  /** Allocates initial mutable abort and recovery tracking state. */
  createTracking: _createTracking,
  /** Builds a canonical watch context with normalized scope and job ID. */
  buildContext: _buildContext,
  /** Derives active ownership, scope allowance, and supersession token. */
  getReadState: _getReadState,
  /** Builds explicit TanStack Query options for one scoped job read. */
  buildReadQueryOptions: _buildReadQueryOptions,
  /** Aborts superseded in-flight reads and restarts when still active owner. */
  syncActiveRead: _syncActiveRead,
  /** Removes revoked-scope query cache entries when scope is disallowed. */
  syncRevokedScope: _syncRevokedScope,
  /** Recovers an active owner left idle with no data after initial cancel. */
  recoverInitialIdle: _recoverInitialIdle,
  /** Reconciles an active watch via its single enabled polling observer. */
  reconcileWatch: _reconcileWatch,
};
