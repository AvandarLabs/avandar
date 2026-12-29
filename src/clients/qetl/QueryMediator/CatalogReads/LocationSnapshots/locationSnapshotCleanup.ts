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
  LocationBuilderDiscardGuard,
  LocationSnapshotKind,
  LocationSnapshotRequestToken,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

const FOUND_CLIENT_PREFIX = "GeocodedAddressClient";

function _clearBootstrapQueryStaleData(query: Query): void {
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
  return currentInFlight === undefined || currentInFlight.requestId === requestId;
}

function _canBuilderGuardDiscard(guard: LocationBuilderDiscardGuard): boolean {
  const { queryClient, queryKey, liveQuery, kind, datasetId, guardRequestId } =
    guard;
  if (
    liveQuery === undefined ||
    queryClient.getQueryCache().find({ queryKey }) !== liveQuery
  ) {
    return false;
  }
  if (
    getDatasetSnapshotEpoch(datasetId) !== guard.snapshotEpoch ||
    (kind === "found" && getDatasetFoundEpoch(datasetId) !== guard.foundEpoch)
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
    if (cancelFetch && query.state.fetchStatus !== "idle") {
      void query.cancel({ revert: false, silent: true });
    }
    if (
      query.state.data !== undefined ||
      (cancelFetch && query.state.fetchStatus !== "idle")
    ) {
      query.setState({
        ...query.state,
        data: undefined,
        dataUpdatedAt: 0,
        status: "pending",
        isInvalidated: markInvalidated ? true : query.state.isInvalidated,
        fetchStatus: cancelFetch ? "idle" : query.state.fetchStatus,
      });
    }
  });
}

/** Clears stale cached data and proofs on error while preserving error state. */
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
    void query.cancel({ revert: false, silent: true });
    query.setState({
      ...query.state,
      data: undefined,
      dataUpdatedAt: 0,
      status: "pending",
      fetchStatus: "idle",
    });
  });
  queryClient.getQueryCache().remove(query);
}

/**
 * Cancels and removes matching found-location queries for `datasetId`, while
 * clearing only stale data on any active caller bootstrapping its binding.
 */
export function cancelAndRemoveFoundQueriesForDataset(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId?: Dataset.Id;
    excludeQuery?: Query;
  }>,
): void {
  const { queryClient, datasetId, excludeQuery } = options;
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
      if (
        query === excludeQuery ||
        isActiveFoundBuilderBootstrapQuery(query)
      ) {
        _clearBootstrapQueryStaleData(query);
        return;
      }
      cancelResetAndRemoveLocationQuery({ queryClient, query });
    });
}

/** Captures a pre-token monotone guard for a dataset-only builder attempt. */
export function captureBuilderDiscardGuard(
  options: Readonly<{
    queryClient: QueryClient;
    queryKey: QueryKey;
    liveQuery: Query | undefined;
    kind: LocationSnapshotKind;
    datasetId: Dataset.Id;
  }>,
): LocationBuilderDiscardGuard {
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

/** Discards stale data on unsafe failure only if `token` still owns `liveQuery`. */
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

/** Discards stale data on pre-token builder failure only if `guard` still owns `liveQuery`. */
export function discardBuilderQueryIfOwned(
  guard: LocationBuilderDiscardGuard,
): void {
  if (!_canBuilderGuardDiscard(guard) || guard.liveQuery === undefined) {
    return;
  }
  cancelAndClearQueryData({
    query: guard.liveQuery,
    markInvalidated: true,
    cancelFetch: false,
  });
}
