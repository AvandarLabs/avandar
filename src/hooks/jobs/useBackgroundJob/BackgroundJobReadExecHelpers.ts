import { where } from "@avandar/utils";
import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { forJobSession } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobClientError } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClientError";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { logSafeBackgroundJobFailure } from "@/hooks/jobs/useBackgroundJob/logSafeBackgroundJobFailure";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  JobScope,
  JobTicket,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

/**
 * Tagged payload separating `confirmed` rows (or `undefined` when absent or
 * denied) from `transient` failures with a monotonic `sequence`.
 */
export type BackgroundJobReadQueryData =
  | Readonly<{
      kind: "confirmed";
      row: BackgroundJob.T | undefined;
      sequence: number;
    }>
  | Readonly<{ kind: "transient"; sequence: number }>;

/** Canonical scoped read identity shared by `useBackgroundJobRead` helpers. */
export type BackgroundJobReadContext = Readonly<{
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  subscriber: string;
  queryClient: QueryClient;
}>;

/** Mutable per-hook ref state tracking active abort and recovery tokens. */
export type BackgroundJobReadTracking = {
  signal: AbortSignal | undefined;
  attemptedToken: string | undefined;
  cancelledKey: string | undefined;
  recoveredToken: string | undefined;
};

/** Possibly incomplete owner scope fields read from a hook's props. */
export type BackgroundJobScopeInput = {
  platform: JobScope["platform"] | undefined;
  userId: string | undefined;
  generation: number | undefined;
  mainGeneration: number | undefined;
};

type DeclineReadOptions = Readonly<{
  queryClient: QueryClient;
  scope: Readonly<JobScope>;
  id: BackgroundJob.Id;
  signal: AbortSignal;
  sequence: number;
}>;

type ApplyConfirmedRowOptions = Readonly<{
  lease: Readonly<WatchedJobLease>;
  row: BackgroundJob.T;
  hadActive: boolean;
  queryClient: QueryClient;
  signal: AbortSignal;
}>;

/** Options for executing one lease-fenced `getById` read inside `queryFn`. */
export type ExecuteScopedReadOptions = BackgroundJobReadContext &
  Readonly<{
    signal: AbortSignal;
    trackingRef: RefObject<BackgroundJobReadTracking>;
  }>;

function _normalizeJobId(id: BackgroundJob.Id): BackgroundJob.Id {
  // Lowercasing strips the branded UUID type; a single narrow cast keeps
  // canonical key casing aligned with `WatchedBackgroundJobsStore`.
  return WatchedBackgroundJobsStoreScopeHelpers.normalizeJobId(
    id,
  ) as BackgroundJob.Id;
}

function _normalizeScope(
  input: Readonly<BackgroundJobScopeInput>,
): JobScope | undefined {
  const { platform, userId, generation, mainGeneration } = input;
  if (!platform || userId === undefined || generation === undefined) {
    return undefined;
  }
  return BackgroundJobKeys.scope(
    platform === "desktop"
      ? { platform, userId, generation, mainGeneration: mainGeneration ?? 0 }
      : { platform, userId, generation },
  )[1];
}

function _captureReadyTicket(scope: Readonly<JobScope>): JobTicket | undefined {
  const { state, scope: liveScope, revision } = JobSession.getSnapshot();
  if (JobSession.isTransitioning() || state !== "ready" || !liveScope) {
    return undefined;
  }
  return WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
    first: liveScope,
    second: scope,
  })
    ? { scope: liveScope, revision }
    : undefined;
}

function _isTicketCurrent(ticket: Readonly<JobTicket>): boolean {
  const ready = JobSession.getSnapshot().state === "ready";
  return !JobSession.isTransitioning() && ready
    ? JobSession.isCurrent(ticket.scope, ticket.revision)
    : false;
}

function _isActiveOwner(
  context: BackgroundJobReadContext | undefined,
): boolean {
  if (!context || !_captureReadyTicket(context.scope)) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(context.scope, context.id);
  return watch?.status === "active" && watch.owner === context.subscriber;
}

function _isLeaseCurrent(lease: Readonly<WatchedJobLease>): boolean {
  if (!_isTicketCurrent(lease)) {
    return false;
  }
  const watch = WatchedBackgroundJobsStore.get(lease.scope, lease.remoteId);
  const liveLease = watch?.currentLease;
  return (
    watch?.status === "active" &&
    liveLease !== undefined &&
    WatchedBackgroundJobsStoreScopeHelpers.isSameLease({
      first: liveLease,
      second: lease,
    })
  );
}

function _removeScopeIfRevoked(options: {
  queryClient: QueryClient;
  scope: Readonly<JobScope>;
}): void {
  const { queryClient, scope } = options;
  if (
    !WatchedBackgroundJobsStoreScopeHelpers.isScopeAllowedByLiveSession(scope)
  ) {
    const scopeKey = BackgroundJobKeys.scope(scope);
    void queryClient.cancelQueries({ queryKey: scopeKey });
    queryClient.removeQueries({ queryKey: scopeKey });
  }
}

function _declineRead(options: DeclineReadOptions): BackgroundJobReadQueryData {
  const { queryClient, scope, id, signal, sequence } = options;
  if (!signal.aborted) {
    const queryKey = BackgroundJobKeys.byId(scope, _normalizeJobId(id));
    void queryClient.cancelQueries({ queryKey, exact: true });
  }
  _removeScopeIfRevoked({ queryClient, scope });
  return { kind: "transient", sequence };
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
  const controller = new AbortController();
  const isWakeLive = (): boolean => {
    if (!_isTicketCurrent(lease)) {
      return false;
    }
    const watch = WatchedBackgroundJobsStore.get(lease.scope, lease.remoteId);
    return (
      watch !== undefined &&
      watch.status === "active" &&
      watch.incarnation === lease.incarnation &&
      watch.owner !== undefined &&
      watch.wakeInFlight
    );
  };
  const abortIfStale = () => {
    if (!controller.signal.aborted && !isWakeLive()) {
      controller.abort();
    }
  };
  const unsubscribeWatch = WatchedBackgroundJobsStore.subscribe(abortIfStale);
  const unsubscribeSession = JobSession.subscribe(abortIfStale, {
    passive: true,
  });
  abortIfStale();
  void forJobSession(lease, controller.signal)
    .wake()
    .catch((caught: unknown) => {
      if (
        !controller.signal.aborted &&
        isWakeLive() &&
        caught instanceof SessionExpiredError
      ) {
        JobSession.suspend(lease);
      }
    })
    .finally(() => {
      unsubscribeWatch();
      unsubscribeSession();
      WatchedBackgroundJobsStore.settleWake(lease);
    });
}

function _applyConfirmedRow(
  options: ApplyConfirmedRowOptions,
): BackgroundJobReadQueryData {
  const { lease, row, hadActive, queryClient, signal } = options;
  const sequence = lease.readSequence;
  if (!WatchedBackgroundJobsStore.acceptRead(lease, row)) {
    return _declineRead({
      queryClient,
      scope: lease.scope,
      id: lease.remoteId,
      signal,
      sequence,
    });
  }
  BackgroundJobProgressMirror.showConfirmedRead({
    scope: lease.scope,
    job: row,
  });
  if (BackgroundJobPolling.isActive(row)) {
    _triggerWake(lease);
  } else if (hadActive && row.datasetId !== undefined) {
    const params = { queryClient, ticket: lease, datasetId: row.datasetId };
    void _invalidateDatasetOutcomes(params).catch(() => {
      // Invalidation errors stay non-fatal after terminal acceptance.
    });
  }
  return { kind: "confirmed", row, sequence };
}

function _recordTransientReadFailure(options: {
  caught: unknown;
  lease: Readonly<WatchedJobLease>;
}): void {
  const { caught, lease } = options;
  const watch = WatchedBackgroundJobsStore.get(lease.scope, lease.remoteId);
  WatchedBackgroundJobsStore.recordReadFailure(lease);
  if (!watch?.hasTransientReadFailure) {
    logSafeBackgroundJobFailure({
      caught,
      devMsg: "Reading background job progress failed",
    });
  }
  BackgroundJobProgressMirror.showTransientFailure(lease);
}

function _applyReadFailure(options: {
  caught: unknown;
  lease: Readonly<WatchedJobLease>;
  signal: AbortSignal;
  queryClient: QueryClient;
}): BackgroundJobReadQueryData {
  const { caught, lease, signal, queryClient } = options;
  const decline = () => {
    return _declineRead({
      queryClient,
      scope: lease.scope,
      id: lease.remoteId,
      signal,
      sequence: lease.readSequence,
    });
  };
  if (signal.aborted) {
    return decline();
  }
  const kind =
    caught instanceof BackgroundJobClientError ? caught.kind : undefined;
  if (kind === "forbidden") {
    return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "denied" })
      ? { kind: "confirmed", row: undefined, sequence: lease.readSequence }
      : decline();
  }
  if (kind === "stale" || kind === "unavailable") {
    return decline();
  }
  if (caught instanceof SessionExpiredError) {
    JobSession.suspend(lease);
    return decline();
  }
  if (!_isLeaseCurrent(lease)) {
    return decline();
  }
  _recordTransientReadFailure({ caught, lease });
  return { kind: "transient", sequence: lease.readSequence };
}

async function _executeScopedRead(
  options: ExecuteScopedReadOptions,
): Promise<BackgroundJobReadQueryData> {
  const { scope, id, subscriber, signal, queryClient, trackingRef } = options;
  const ticket = signal.aborted ? undefined : _captureReadyTicket(scope);
  const lastRow = WatchedBackgroundJobsStore.get(scope, id)?.lastRow;
  const readInput = ticket
    ? { subscriber, revision: ticket.revision }
    : undefined;
  const lease = readInput
    ? WatchedBackgroundJobsStore.beginRead(scope, id, readInput)
    : undefined;
  if (lease === undefined) {
    return _declineRead({ queryClient, scope, id, signal, sequence: 0 });
  }
  const sequence = lease.readSequence;
  trackingRef.current.attemptedToken = `${lease.revision}:${lease.incarnation}`;
  try {
    trackingRef.current.signal = signal;
    const row = await (async () => {
      try {
        return await forJobSession(lease, signal).getById({ jobId: id });
      } finally {
        if (trackingRef.current.signal === signal) {
          trackingRef.current.signal = undefined;
        }
      }
    })();
    if (signal.aborted) {
      return _declineRead({ queryClient, scope, id, signal, sequence });
    }
    if (row === undefined) {
      return WatchedBackgroundJobsStore.acceptRead(lease, { kind: "missing" })
        ? { kind: "confirmed", row: undefined, sequence: sequence }
        : _declineRead({ queryClient, scope, id, signal, sequence });
    }
    const hadActive = BackgroundJobPolling.isActive(lastRow);
    return _applyConfirmedRow({ lease, row, hadActive, queryClient, signal });
  } catch (caught: unknown) {
    return _applyReadFailure({ caught, lease, signal, queryClient });
  }
}

/**
 * Lease-fenced `getById` execution, declined-read cancellation, wake
 * scheduling, and dataset outcome invalidation helpers used exclusively by
 * `BackgroundJobReadHelpers`, `useBackgroundJobRead`, and
 * `BackgroundJobCancelHelpers`.
 */
export const BackgroundJobReadExecHelpers = {
  /** Normalizes a background job UUID to canonical lowercase casing. */
  normalizeJobId: _normalizeJobId,
  /**
   * Builds the canonical frozen scope, or `undefined` while fields are
   * missing.
   */
  normalizeScope: _normalizeScope,
  /** Captures a ready `JobTicket` matching `scope`, or `undefined`. */
  captureReadyTicket: _captureReadyTicket,
  /** Reports whether `ticket` still matches the ready live `JobSession`. */
  isTicketCurrent: _isTicketCurrent,
  /** Reports whether `context` is the ready active polling owner. */
  isActiveOwner: _isActiveOwner,
  /** Cancels and removes `QueryCache` entries if `scope` is disallowed. */
  removeScopeIfRevoked: _removeScopeIfRevoked,
  /** Runs one lease-fenced scoped read with cache-write fencing on decline. */
  executeScopedRead: _executeScopedRead,
};
