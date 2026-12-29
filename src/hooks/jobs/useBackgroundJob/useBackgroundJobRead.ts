import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  BackgroundJobClientError,
  forJobSession,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import {
  BACKGROUND_JOB_QUERY_META,
  BackgroundJobKeys,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import {
  BACKGROUND_JOB_POLL_INTERVAL_MS,
  BackgroundJobPolling,
} from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { UseQueryOptions } from "@avandar/query-hooks";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

/**
 * Tagged payload separating `confirmed` rows (or `null` when absent/denied)
 * from `transient` failures with a monotonic `sequence`.
 */
export type BackgroundJobReadQueryData =
  | Readonly<{
      kind: "confirmed";
      row: BackgroundJob.T | null;
      sequence: number;
    }>
  | Readonly<{ kind: "transient"; sequence: number }>;
const IDLE_KEY = Object.freeze(["BackgroundJobClient", "idle"] as const);
const GET_SESSION = JobSession.getSnapshot;
const WATCH_SUB = WatchedBackgroundJobsStore.subscribe;
const WATCH_VER = WatchedBackgroundJobsStore.getVersion;
type ReadQueryKey = ReturnType<typeof BackgroundJobKeys.byId> | typeof IDLE_KEY;
type WatchContext = Readonly<{
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
  queryClient: QueryClient;
}>;
type SignalRef = RefObject<AbortSignal | undefined>;
type ScopedReadOptions = WatchContext &
  Readonly<{ signal: AbortSignal; signalRef: SignalRef }>;
function _normalizeScope(options: {
  platform: JobScope["platform"] | undefined;
  userId: string | undefined;
  gen: number | undefined;
  main: number | undefined;
}): JobScope | undefined {
  const { platform, userId, gen, main } = options;
  if (!platform || userId === undefined || gen === undefined) {
    return undefined;
  }
  return BackgroundJobKeys.scope(
    platform === "desktop"
      ? { platform, userId, generation: gen, mainGeneration: main ?? 0 }
      : { platform, userId, generation: gen },
  )[1];
}
function _captureReadyTicket(scope: Readonly<JobScope>): JobTicket | undefined {
  const { state, scope: live, revision } = JobSession.getSnapshot();
  if (JobSession.isTransitioning() || state !== "ready" || !live) {
    return undefined;
  }
  const pair = { first: live, second: scope };
  return WatchedBackgroundJobsStoreScopeHelpers.isSameScope(pair)
    ? { scope: live, revision }
    : undefined;
}
function _isTicketCurrent(ticket: Readonly<JobTicket>): boolean {
  const ready = JobSession.getSnapshot().state === "ready";
  return !JobSession.isTransitioning() && ready
    ? JobSession.isCurrent(ticket.scope, ticket.revision)
    : false;
}
function _isActiveOwner(context: WatchContext | undefined): boolean {
  if (!context || !_captureReadyTicket(context.scope)) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(context.scope, context.id);
  return watch?.status === "active" && watch.owner === context.subscriber;
}
async function _invalidateDatasetOutcomes(options: {
  queryClient: QueryClient;
  ticket: Readonly<JobTicket>;
  datasetId: NonNullable<BackgroundJob.T["datasetId"]>;
}): Promise<void> {
  const { queryClient, ticket, datasetId } = options;
  if (!_isTicketCurrent(ticket)) {
    return;
  }
  const keys = [
    GeocodedAddressClient.QueryKeys.getAllByDatasetId({ datasetId }),
    DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({ datasetId }),
    DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "eq", datasetId)),
    DatasetClient.QueryKeys.getById({ id: datasetId }),
  ] as const;
  await queryClient.cancelQueries({ queryKey: keys[0], exact: true });
  await keys.reduce(async (chain, queryKey) => {
    await chain;
    if (_isTicketCurrent(ticket)) {
      const target = { queryKey, exact: true, refetchType: "none" as const };
      await queryClient.invalidateQueries(target);
    }
  }, Promise.resolve());
}
function _triggerWake(lease: Readonly<WatchedJobLease>): void {
  if (!WatchedBackgroundJobsStore.reserveWake(lease, Date.now())) {
    return;
  }
  void forJobSession(lease)
    .wake()
    .catch((caught: unknown) => {
      if (caught instanceof SessionExpiredError) {
        JobSession.suspend(lease);
      }
    })
    .finally(() => {
      WatchedBackgroundJobsStore.settleWake(lease);
    });
}
function _applyConfirmedRow(options: {
  lease: Readonly<WatchedJobLease>;
  row: BackgroundJob.T;
  hadActive: boolean;
  queryClient: QueryClient;
}): BackgroundJobReadQueryData {
  const { lease, row, hadActive, queryClient } = options;
  const seq = lease.readSequence;
  if (!WatchedBackgroundJobsStore.acceptRead(lease, row)) {
    return { kind: "transient", sequence: seq };
  }
  const mirror = { scope: lease.scope, job: row };
  BackgroundJobProgressMirror.showConfirmedRead(mirror);
  if (BackgroundJobPolling.isActive(row)) {
    _triggerWake(lease);
  } else if (hadActive && row.datasetId !== undefined) {
    const params = { queryClient, ticket: lease, datasetId: row.datasetId };
    void _invalidateDatasetOutcomes(params).catch(() => {
      // Invalidation errors stay non-fatal after terminal acceptance.
    });
  }
  return { kind: "confirmed", row, sequence: seq };
}
function _applyReadFailure(options: {
  caught: unknown;
  lease: Readonly<WatchedJobLease>;
  signal: AbortSignal;
}): BackgroundJobReadQueryData {
  const { caught, lease, signal } = options;
  const seq = lease.readSequence;
  const transient = { kind: "transient" as const, sequence: seq };
  if (signal.aborted) {
    return transient;
  }
  const kind =
    caught instanceof BackgroundJobClientError ? caught.kind : undefined;
  if (kind === "forbidden") {
    return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "denied" })
      ? { kind: "confirmed", row: null, sequence: seq }
      : transient;
  }
  if (kind === "stale" || kind === "unavailable") {
    return transient;
  }
  if (caught instanceof SessionExpiredError) {
    JobSession.suspend(lease);
    return transient;
  }
  BackgroundJobProgressMirror.showTransientFailure(lease);
  return transient;
}
async function _executeScopedRead(
  options: ScopedReadOptions,
): Promise<BackgroundJobReadQueryData> {
  const { scope, id, subscriber, signal, queryClient, signalRef } = options;
  const ticket = signal.aborted ? undefined : _captureReadyTicket(scope);
  const lastRow = WatchedBackgroundJobsStore.get(scope, id)?.lastRow;
  const readArg = ticket ? { subscriber, revision: ticket.revision } : null;
  const lease = readArg
    ? WatchedBackgroundJobsStore.beginRead(scope, id, readArg)
    : undefined;
  if (lease === undefined) {
    const key = BackgroundJobKeys.byId(scope, id);
    const cached = queryClient.getQueryData<BackgroundJobReadQueryData>(key);
    return cached ?? { kind: "transient", sequence: 0 };
  }
  const seq = lease.readSequence;
  try {
    let row: BackgroundJob.T | undefined;
    signalRef.current = signal;
    try {
      row = await forJobSession(lease, signal).getById({ jobId: id });
    } finally {
      if (signalRef.current === signal) {
        signalRef.current = undefined;
      }
    }
    if (signal.aborted) {
      return { kind: "transient", sequence: seq };
    }
    if (row === undefined) {
      return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "missing" })
        ? { kind: "confirmed", row: null, sequence: seq }
        : { kind: "transient", sequence: seq };
    }
    const hadActive = BackgroundJobPolling.isActive(lastRow);
    return _applyConfirmedRow({ lease, row, hadActive, queryClient });
  } catch (caught: unknown) {
    return _applyReadFailure({ caught, lease, signal });
  }
}
function _buildReadQueryOptions(options: {
  enabled: boolean;
  context: WatchContext | undefined;
  signalRef: SignalRef;
}): UseQueryOptions<
  BackgroundJobReadQueryData,
  BackgroundJobReadQueryData,
  ReadQueryKey
> {
  const { enabled, context, signalRef } = options;
  return {
    queryKey: context
      ? BackgroundJobKeys.byId(context.scope, context.id)
      : IDLE_KEY,
    queryFn: ({ signal }) => {
      return context
        ? _executeScopedRead({ ...context, signal, signalRef })
        : Promise.resolve({ kind: "transient", sequence: 0 });
    },
    enabled,
    meta: BACKGROUND_JOB_QUERY_META,
    retry: false,
    staleTime: 0,
    refetchInterval: ({ state: { data } }) => {
      if (!enabled || !context || !data) {
        return false;
      }
      if (data.kind === "confirmed") {
        return BackgroundJobPolling.getPollInterval(data.row ?? undefined);
      }
      return _isActiveOwner(context) ? BACKGROUND_JOB_POLL_INTERVAL_MS : false;
    },
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    usePreviousDataAsPlaceholder: false,
    networkMode: "always",
  };
}
function _reconcileWatch(options: {
  context: WatchContext | undefined;
  refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
}): void {
  const { context, refetch } = options;
  const watch =
    context && _captureReadyTicket(context.scope)
      ? WatchedBackgroundJobsStore.get(context.scope, context.id)
      : undefined;
  if (!context || watch?.status !== "active" || watch.owner === undefined) {
    return;
  }
  if (watch.owner === context.subscriber) {
    void refetch({ cancelRefetch: false });
    return;
  }
  const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
  const active = context.queryClient
    .getQueryCache()
    .find({ queryKey, exact: true })
    ?.observers.find((obs) => {
      return obs.options.enabled === true;
    });
  void active?.refetch({ cancelRefetch: false });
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
  const signalRef = useRef<AbortSignal | undefined>(undefined);
  useSyncExternalStore(JobSession.subscribe, GET_SESSION, GET_SESSION);
  useSyncExternalStore(WATCH_SUB, WATCH_VER, WATCH_VER);
  const platform = scope?.platform;
  const userId = scope?.userId;
  const gen = scope?.generation;
  const main = scope?.platform === "desktop" ? scope.mainGeneration : undefined;
  const context = useMemo(() => {
    const norm = _normalizeScope({ platform, userId, gen, main });
    return norm && id
      ? { scope: norm, id, subscriber, queryClient }
      : undefined;
  }, [platform, userId, gen, main, id, subscriber, queryClient]);
  const enabled = _isActiveOwner(context);
  const queryConfig = _buildReadQueryOptions({ enabled, context, signalRef });
  const [, , { refetch }] = useQuery(queryConfig);
  useEffect(() => {
    if (!enabled || !context) {
      return;
    }
    const queryKey = BackgroundJobKeys.byId(context.scope, context.id);
    return () => {
      if (signalRef.current !== undefined) {
        signalRef.current = undefined;
        void context.queryClient.cancelQueries({ queryKey, exact: true });
      }
    };
  }, [enabled, context]);
  return useMemo(() => {
    return {
      reconcile: () => {
        _reconcileWatch({ context, refetch });
      },
    };
  }, [context, refetch]);
}
