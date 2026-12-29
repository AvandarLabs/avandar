import { useQuery } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useSyncExternalStore } from "react";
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

/**
 * Tagged TanStack Query cache payload for one scoped background job read,
 * keeping confirmed absence (`null`) distinct from transient failures.
 */
export type BackgroundJobReadQueryData =
  | Readonly<{
      kind: "confirmed";
      row: BackgroundJob.T | null;
      sequence: number;
    }>
  | Readonly<{ kind: "transient"; sequence: number }>;

const IDLE_QUERY_KEY = Object.freeze(["BackgroundJobClient", "idle"] as const);
type ReadQueryKey =
  | ReturnType<typeof BackgroundJobKeys.byId>
  | typeof IDLE_QUERY_KEY;
type WatchContext = Readonly<{
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
  queryClient: QueryClient;
}>;
type ConfirmedRowOptions = Readonly<{
  lease: Readonly<WatchedJobLease>;
  signal: AbortSignal;
  row: BackgroundJob.T;
  hadActive: boolean;
  queryClient: QueryClient;
}>;

function _captureReadyTicket(scope: Readonly<JobScope>): JobTicket | undefined {
  const snap = JobSession.getSnapshot();
  if (JobSession.isTransitioning() || snap.state !== "ready" || !snap.scope) {
    return undefined;
  }
  const same = WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
    first: snap.scope,
    second: scope,
  });
  return same
    ? Object.freeze({ scope: snap.scope, revision: snap.revision })
    : undefined;
}
function _isTicketCurrent(ticket: Readonly<JobTicket>): boolean {
  return (
    !JobSession.isTransitioning() &&
    JobSession.getSnapshot().state === "ready" &&
    JobSession.isCurrent(ticket.scope, ticket.revision)
  );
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
  const foundKey = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
    datasetId,
  });
  await queryClient.cancelQueries({ queryKey: foundKey, exact: true });
  const keys = [
    foundKey,
    DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({ datasetId }),
    DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "eq", datasetId)),
    DatasetClient.QueryKeys.getById({ id: datasetId }),
  ] as const;
  await keys.reduce(async (chain, queryKey) => {
    await chain;
    if (_isTicketCurrent(ticket)) {
      const filter = { queryKey, exact: true, refetchType: "none" as const };
      await queryClient.invalidateQueries(filter);
    }
  }, Promise.resolve());
}
function _triggerWake(options: {
  lease: Readonly<WatchedJobLease>;
  signal: AbortSignal;
}): void {
  const { lease, signal } = options;
  if (!WatchedBackgroundJobsStore.reserveWake(lease, Date.now())) {
    return;
  }
  void forJobSession(lease, signal)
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
function _applyConfirmedRow(
  options: ConfirmedRowOptions,
): BackgroundJobReadQueryData {
  const { lease, signal, row, hadActive, queryClient } = options;
  if (!WatchedBackgroundJobsStore.acceptRead(lease, row)) {
    return { kind: "transient", sequence: lease.readSequence };
  }
  BackgroundJobProgressMirror.showConfirmedRead({
    scope: lease.scope,
    job: row,
  });
  if (BackgroundJobPolling.isActive(row)) {
    _triggerWake({ lease, signal });
  } else if (hadActive && row.datasetId !== undefined) {
    const { datasetId } = row;
    void _invalidateDatasetOutcomes({
      queryClient,
      ticket: lease,
      datasetId,
    }).catch(() => {
      // Invalidation errors stay non-fatal after terminal acceptance.
    });
  }
  return { kind: "confirmed", row, sequence: lease.readSequence };
}
function _handleReadFailure(options: {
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
  if (caught instanceof BackgroundJobClientError) {
    if (caught.kind === "forbidden") {
      return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "denied" })
        ? { kind: "confirmed", row: null, sequence: seq }
        : transient;
    }
    if (caught.kind === "stale" || caught.kind === "unavailable") {
      return transient;
    }
  }
  if (caught instanceof SessionExpiredError) {
    JobSession.suspend(lease);
    return transient;
  }
  BackgroundJobProgressMirror.showTransientFailure(lease);
  return transient;
}
async function _executeScopedRead(
  options: WatchContext & Readonly<{ signal: AbortSignal }>,
): Promise<BackgroundJobReadQueryData> {
  const { scope, id, subscriber, signal, queryClient } = options;
  const ticket = signal.aborted ? undefined : _captureReadyTicket(scope);
  const hadActive = BackgroundJobPolling.isActive(
    WatchedBackgroundJobsStore.get(scope, id)?.lastRow,
  );
  const lease = ticket
    ? WatchedBackgroundJobsStore.beginRead(scope, id, {
        subscriber,
        revision: ticket.revision,
      })
    : undefined;
  if (lease === undefined) {
    return { kind: "transient", sequence: 0 };
  }
  try {
    const row = await forJobSession(lease, signal).getById({ jobId: id });
    if (signal.aborted) {
      return { kind: "transient", sequence: lease.readSequence };
    }
    if (row === undefined) {
      return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "missing" })
        ? { kind: "confirmed", row: null, sequence: lease.readSequence }
        : { kind: "transient", sequence: lease.readSequence };
    }
    return _applyConfirmedRow({ lease, signal, row, hadActive, queryClient });
  } catch (caught: unknown) {
    return _handleReadFailure({ caught, lease, signal });
  }
}
function _buildReadQueryOptions(options: {
  isQueryEnabled: boolean;
  context: WatchContext | undefined;
}): UseQueryOptions<
  BackgroundJobReadQueryData,
  BackgroundJobReadQueryData,
  ReadQueryKey
> {
  const { isQueryEnabled, context } = options;
  const queryKey = context
    ? BackgroundJobKeys.byId(context.scope, context.id)
    : IDLE_QUERY_KEY;
  return {
    queryKey,
    queryFn: ({ signal }) => {
      return context
        ? _executeScopedRead({ ...context, signal })
        : Promise.resolve({ kind: "transient", sequence: 0 });
    },
    enabled: isQueryEnabled,
    meta: BACKGROUND_JOB_QUERY_META,
    retry: false,
    staleTime: 0,
    refetchInterval: ({ state: { data } }) => {
      if (!isQueryEnabled || !context || !data) {
        return false;
      }
      if (data.kind === "confirmed") {
        return BackgroundJobPolling.getPollInterval(data.row ?? undefined);
      }
      const watch = WatchedBackgroundJobsStore.get(context.scope, context.id);
      return watch?.status === "active" && _captureReadyTicket(context.scope)
        ? BACKGROUND_JOB_POLL_INTERVAL_MS
        : false;
    },
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    usePreviousDataAsPlaceholder: false,
    networkMode: "always",
  };
}
function _cancelActiveReadIfOwned(context: WatchContext): void {
  const { scope, id, subscriber, queryClient } = context;
  const watch = WatchedBackgroundJobsStore.get(scope, id);
  const owned = watch?.owner === undefined || watch.owner === subscriber;
  if (watch?.status === "active" && owned) {
    void queryClient.cancelQueries({
      queryKey: BackgroundJobKeys.byId(scope, id),
      exact: true,
    });
  }
}
function _reconcileWatch(options: {
  context: WatchContext | undefined;
  refetch: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
}): void {
  const { context, refetch } = options;
  if (!context || !_captureReadyTicket(context.scope)) {
    return;
  }
  const watch = WatchedBackgroundJobsStore.get(context.scope, context.id);
  if (watch?.status !== "active" || watch.owner === undefined) {
    return;
  }
  if (watch.owner === context.subscriber) {
    void refetch({ cancelRefetch: false });
    return;
  }
  const query = context.queryClient.getQueryCache().find({
    queryKey: BackgroundJobKeys.byId(context.scope, context.id),
    exact: true,
  });
  const active = query?.observers.find((obs) => {
    return obs.options.enabled === true;
  });
  if (active !== undefined) {
    void active.refetch({ cancelRefetch: false });
  }
}

/**
 * Owns the single elected TanStack Query polling observer for one scoped job,
 * applies reads once, fires wakes, invalidates dataset keys, and reconciles.
 */
export function useBackgroundJobRead(
  scope: Readonly<JobScope> | undefined,
  id: BackgroundJob.Id | undefined,
  subscriber: string,
): Readonly<{ reconcile: () => void }> {
  const queryClient = useQueryClient();
  useSyncExternalStore(JobSession.subscribe, JobSession.getSnapshot);
  useSyncExternalStore(
    WatchedBackgroundJobsStore.subscribe,
    WatchedBackgroundJobsStore.getVersion,
  );
  const context =
    scope && id ? { scope, id, subscriber, queryClient } : undefined;
  const watch =
    context && _captureReadyTicket(context.scope)
      ? WatchedBackgroundJobsStore.get(context.scope, context.id)
      : undefined;
  const enabled = watch?.status === "active" && watch.owner === subscriber;
  const [, , { refetch }] = useQuery(
    _buildReadQueryOptions({ isQueryEnabled: enabled, context }),
  );
  useEffect(() => {
    if (!enabled || !scope || !id) {
      return;
    }
    return () => {
      _cancelActiveReadIfOwned({ scope, id, subscriber, queryClient });
    };
  }, [enabled, scope, id, subscriber, queryClient]);
  const reconcile = useCallback((): void => {
    const target =
      scope && id ? { scope, id, subscriber, queryClient } : undefined;
    _reconcileWatch({ context: target, refetch });
  }, [queryClient, scope, id, subscriber, refetch]);
  return { reconcile };
}
