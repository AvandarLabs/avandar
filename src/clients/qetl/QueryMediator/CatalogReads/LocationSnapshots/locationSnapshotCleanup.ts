/**
 * Query cancellation, stale-data eviction, error-status preservation, and
 * monotone-guarded failure discard helpers backing `LocationSnapshots`.
 */

import {
  clearAllMetadataForQuery,
  getDatasetFoundEpoch,
  getDatasetIdsFromQueryKey,
  getDatasetSnapshotEpoch,
  getInFlightRequest,
  getLatestBuilderAttemptId,
  getLatestRequestId,
  getProofForQuery,
  isActiveFoundBuilderBootstrapQuery,
  isLatestRequestId,
  nextLocationRequestId,
  setLatestBuilderAttemptId,
  withInternalQueryUpdate,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CaptureBuilderGuardOptions,
  LocationBuilderDiscardGuard,
  LocationSnapshotRequestToken,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient } from "@tanstack/react-query";

const FOUND_CLIENT_PREFIX = "GeocodedAddressClient";

function _clearBootstrapQueryStaleData(query: Query): boolean {
  const hadStaleState =
    query.state.data !== undefined || getProofForQuery(query) !== undefined;
  clearAllMetadataForQuery(query);
  withInternalQueryUpdate(query, () => {
    if (query.state.data !== undefined) {
      query.setState({
        ...query.state,
        data: undefined,
        dataUpdatedAt: 0,
        status: "pending",
        isInvalidated: true,
      });
    }
  });
  return hadStaleState;
}

function _canTokenDiscardQuery(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
  }>,
): boolean {
  const { queryClient, token } = options;
  const { liveQuery, queryKey, kind, ticket, requestId } = token;
  if (queryClient.getQueryCache().find({ queryKey }) !== liveQuery) {
    return false;
  }
  if (!isLatestRequestId({ kind, datasetId: ticket.datasetId, requestId })) {
    return false;
  }
  const latestBuilderAttemptId = getLatestBuilderAttemptId({
    kind,
    datasetId: ticket.datasetId,
  });
  if (
    latestBuilderAttemptId !== undefined &&
    latestBuilderAttemptId > requestId
  ) {
    return false;
  }
  if (
    getDatasetSnapshotEpoch(ticket.datasetId) !== token.snapshotEpoch ||
    (kind === "found" &&
      getDatasetFoundEpoch(ticket.datasetId) !== token.foundEpoch)
  ) {
    return false;
  }
  const currentProof = getProofForQuery(liveQuery);
  if (currentProof !== undefined && currentProof.requestId > requestId) {
    return false;
  }
  const currentInFlight = getInFlightRequest(liveQuery);
  return (
    currentInFlight === undefined || currentInFlight.requestId === requestId
  );
}

/**
 * Reports whether a pre-token builder attempt still owns its `Query` slot and
 * has not been superseded by invalidation, a newer builder attempt, a newer
 * executor request, or a newer snapshot proof.
 */
export function isBuilderGuardCurrent(
  guard: LocationBuilderDiscardGuard,
  options?: Readonly<{ allowEpochAdvance?: boolean }>,
): boolean {
  const { queryClient, queryKey, liveQuery, kind, datasetId, guardRequestId } =
    guard;
  if (
    liveQuery === undefined ||
    queryClient.getQueryCache().find({ queryKey }) !== liveQuery
  ) {
    return false;
  }
  if (
    options?.allowEpochAdvance !== true &&
    (getDatasetSnapshotEpoch(datasetId) !== guard.snapshotEpoch ||
      (kind === "found" &&
        getDatasetFoundEpoch(datasetId) !== guard.foundEpoch))
  ) {
    return false;
  }
  if (getLatestBuilderAttemptId({ kind, datasetId }) !== guardRequestId) {
    return false;
  }
  const latestRequestId = getLatestRequestId({ kind, datasetId });
  if (latestRequestId !== undefined && latestRequestId > guardRequestId) {
    return false;
  }
  const currentProof = getProofForQuery(liveQuery);
  if (currentProof !== undefined && currentProof.requestId > guardRequestId) {
    return false;
  }
  const currentInFlight = getInFlightRequest(liveQuery);
  return (
    currentInFlight === undefined || currentInFlight.requestId <= guardRequestId
  );
}

/** Cancels any active fetch and clears data/proofs without removing `query`. */
export function cancelAndClearQueryData(
  options: Readonly<{
    query: Query;
    markInvalidated: boolean;
    cancelFetch: boolean;
  }>,
): void {
  const { query, markInvalidated, cancelFetch } = options;
  clearAllMetadataForQuery(query);
  withInternalQueryUpdate(query, () => {
    const wasFetching = cancelFetch && query.state.fetchStatus !== "idle";
    if (wasFetching) {
      void query.cancel({ revert: true, silent: false });
    }
    if (query.state.data !== undefined || wasFetching) {
      query.setState({
        ...query.state,
        data: undefined,
        dataUpdatedAt: 0,
        error: null,
        fetchFailureCount: 0,
        fetchFailureReason: null,
        status: "pending",
        isInvalidated: markInvalidated ? true : query.state.isInvalidated,
        fetchStatus: cancelFetch ? "idle" : query.state.fetchStatus,
      });
    }
  });
}

/** Clears stale cached data and proofs on error while keeping error state. */
export function clearStaleDataOnQueryError(query: Query): void {
  clearAllMetadataForQuery(query);
  withInternalQueryUpdate(query, () => {
    if (query.state.data !== undefined) {
      query.setState({
        ...query.state,
        data: undefined,
        dataUpdatedAt: 0,
        isInvalidated: true,
      });
    }
  });
}

/** Cancels, clears, and removes `query` from `queryClient`'s cache. */
export function cancelResetAndRemoveLocationQuery(
  options: Readonly<{ queryClient: QueryClient; query: Query }>,
): void {
  const { queryClient, query } = options;
  clearAllMetadataForQuery(query);
  withInternalQueryUpdate(query, () => {
    void query.cancel({ revert: true, silent: false });
    query.setState({
      ...query.state,
      data: undefined,
      dataUpdatedAt: 0,
      error: null,
      fetchFailureCount: 0,
      fetchFailureReason: null,
      status: "pending",
      fetchStatus: "idle",
    });
    queryClient.getQueryCache().remove(query);
  });
}

/** Clears observed queries in place or removes unobserved queries. */
export function evictOrClearObservedLocationQuery(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    cancelFetch: boolean;
  }>,
): void {
  const { queryClient, query, cancelFetch } = options;
  if (query.getObserversCount() > 0) {
    cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch });
    return;
  }
  cancelResetAndRemoveLocationQuery({ queryClient, query });
}

/**
 * Cancels and clears/removes matching found-location queries for `datasetId`,
 * preserving valid entries matched by `preserveQuery`, keeping mounted
 * observers attached, and clearing stale data on active bootstrap callers.
 */
export function cancelAndRemoveFoundQueriesForDataset(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId?: Dataset.Id;
    excludeQuery?: Query;
    preserveQuery?: (query: Query) => boolean;
  }>,
): number {
  const { queryClient, datasetId, excludeQuery, preserveQuery } = options;
  let affected = 0;
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [FOUND_CLIENT_PREFIX] })
    .filter((query) => {
      if (datasetId === undefined) {
        return true;
      }
      const keyIds = getDatasetIdsFromQueryKey(query.queryKey);
      const proofDatasetId = getProofForQuery(query)?.datasetId;
      return (
        proofDatasetId === datasetId ||
        keyIds.length === 0 ||
        keyIds.includes(datasetId)
      );
    })
    .forEach((query) => {
      if (preserveQuery?.(query) === true) {
        return;
      }
      if (query === excludeQuery || isActiveFoundBuilderBootstrapQuery(query)) {
        if (_clearBootstrapQueryStaleData(query)) {
          affected += 1;
        }
        return;
      }
      affected += 1;
      evictOrClearObservedLocationQuery({
        queryClient,
        query,
        cancelFetch: true,
      });
    });
  return affected;
}

/** Captures a pre-token monotone guard for a dataset-only builder attempt. */
export function captureBuilderDiscardGuard(
  options: CaptureBuilderGuardOptions,
): LocationBuilderDiscardGuard {
  const { liveQuery } = options;
  // Clear a lingering `isInvalidated` flag on an empty Query when a new fetch
  // starts so a subsequent `invalidateQueries` during pre-token authorization
  // still dispatches `"invalidate"` and cancels the attempt.
  if (
    liveQuery !== undefined &&
    liveQuery.state.data === undefined &&
    liveQuery.state.isInvalidated
  ) {
    withInternalQueryUpdate(liveQuery, () => {
      liveQuery.setState({ ...liveQuery.state, isInvalidated: false });
    });
  }
  const guardRequestId = nextLocationRequestId();
  setLatestBuilderAttemptId({
    kind: options.kind,
    datasetId: options.datasetId,
    requestId: guardRequestId,
  });
  return Object.freeze({
    ...options,
    guardRequestId,
    snapshotEpoch: getDatasetSnapshotEpoch(options.datasetId),
    foundEpoch: getDatasetFoundEpoch(options.datasetId),
  });
}

/** Discards stale data on unsafe failure only if `token` owns `liveQuery`. */
export function discardLocationQueryIfOwned(
  options: Readonly<{
    queryClient: QueryClient;
    token: LocationSnapshotRequestToken;
  }>,
): void {
  if (!_canTokenDiscardQuery(options)) {
    return;
  }
  cancelAndClearQueryData({
    query: options.token.liveQuery,
    markInvalidated: true,
    cancelFetch: false,
  });
}

/** Discards stale data on builder failure only if `guard` owns `liveQuery`. */
export function discardBuilderQueryIfOwned(
  guard: LocationBuilderDiscardGuard,
): void {
  if (!isBuilderGuardCurrent(guard) || guard.liveQuery === undefined) {
    return;
  }
  cancelAndClearQueryData({
    query: guard.liveQuery,
    markInvalidated: true,
    cancelFetch: false,
  });
}
