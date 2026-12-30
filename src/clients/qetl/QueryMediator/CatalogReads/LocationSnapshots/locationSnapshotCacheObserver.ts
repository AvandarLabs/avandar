/**
 * Observes TanStack `QueryCache` events (exact and prefix invalidation,
 * cancellation, removal, GC, manual writes, and observer mounts) and
 * `LocationReadScope` revocations to keep snapshot proofs and projections
 * synchronized with zero unbounded secondary caches.
 */

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { isInCatalogOnlyCacheTransition } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import {
  cancelAndClearQueryData,
  cancelAndRemoveFoundQueriesForDataset,
  clearStaleDataOnQueryError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotCleanup";
import {
  isObserverProofCurrentForQuery,
  isProofScopeAndEpochsCurrent,
  promotePendingPublicationIfValid,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotProofPromotion";
import {
  advanceAllTrackedSnapshotEpochs,
  advanceCatalogTransitionSnapshotEpochs,
  advanceDatasetFoundEpoch,
  advanceDatasetSnapshotEpoch,
  clearAllMetadataForQuery,
  clearKnownBindingRevision,
  clearLatestRequestId,
  getAllTrackedDatasetIds,
  getCatalogQueryKindFromKey,
  getDatasetFoundEpoch,
  getDatasetIdsFromQueryKey,
  getKnownBindingRevision,
  getProofForQuery,
  invalidateLocationProjection,
  isInternalQueryUpdate,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LocationSnapshotKind } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type {
  Query,
  QueryCacheNotifyEvent,
  QueryClient,
} from "@tanstack/react-query";

const FOUND_CLIENT_PREFIX = "GeocodedAddressClient";
const observedQueryClients = new WeakMap<QueryClient, () => void>();
let scopeSubscribed = false;

export { isObserverProofCurrentForQuery, promotePendingPublicationIfValid };

function _ensureScopeSubscription(): void {
  if (scopeSubscribed) {
    return;
  }
  scopeSubscribed = true;
  LocationReadScope.subscribe((event) => {
    if (event.scope === "dataset") {
      advanceDatasetSnapshotEpoch(event.datasetId);
      advanceDatasetFoundEpoch(event.datasetId);
      clearKnownBindingRevision(event.datasetId);
      clearLatestRequestId({ kind: "binding", datasetId: event.datasetId });
      clearLatestRequestId({ kind: "found", datasetId: event.datasetId });
      return;
    }
    if (event.scope === "catalog") {
      advanceCatalogTransitionSnapshotEpochs(
        LocationReadScope.getTrackedJoinedDatasetIds(),
      );
      return;
    }
    advanceAllTrackedSnapshotEpochs();
  });
}

function _invalidateProjectionForCacheEvent(datasetId: Dataset.Id): void {
  if (isInCatalogOnlyCacheTransition()) {
    if (LocationReadScope.getTrackedJoinedDatasetIds().includes(datasetId)) {
      invalidateLocationProjection(datasetId);
    }
    return;
  }
  invalidateLocationProjection(datasetId);
}

function _getAffectedDatasetIds(query: Query): Dataset.Id[] {
  const proofDatasetId = getProofForQuery(query)?.datasetId;
  if (proofDatasetId !== undefined) {
    return [proofDatasetId];
  }
  const keyIds = getDatasetIdsFromQueryKey(query.queryKey);
  return keyIds.length > 0 ? keyIds : getAllTrackedDatasetIds();
}

function _isOrdinaryUnboundCatalogTransition(
  options: Readonly<{ datasetId: Dataset.Id; kind: LocationSnapshotKind }>,
): boolean {
  const { datasetId, kind } = options;
  return (
    isInCatalogOnlyCacheTransition() &&
    kind === "binding" &&
    getKnownBindingRevision(datasetId) === null &&
    getDatasetFoundEpoch(datasetId) === 0 &&
    !LocationReadScope.getTrackedJoinedDatasetIds().includes(datasetId)
  );
}

function _advanceEpochsAndInvalidate(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    kind: LocationSnapshotKind;
    clearBothRequestSlots: boolean;
  }>,
): void {
  const { datasetIds, kind, clearBothRequestSlots } = options;
  datasetIds.forEach((datasetId) => {
    const preserveUnboundEpochs = _isOrdinaryUnboundCatalogTransition({
      datasetId,
      kind,
    });
    if (kind === "binding") {
      clearKnownBindingRevision(datasetId);
      if (!preserveUnboundEpochs) {
        advanceDatasetSnapshotEpoch(datasetId);
      }
      if (clearBothRequestSlots) {
        clearLatestRequestId({ kind: "binding", datasetId });
      }
    }
    if (!preserveUnboundEpochs) {
      advanceDatasetFoundEpoch(datasetId);
    }
    clearLatestRequestId({
      kind: clearBothRequestSlots ? "found" : kind,
      datasetId,
    });
    _invalidateProjectionForCacheEvent(datasetId);
  });
}

function _hasMountedVerifiedFoundQuery(
  options: Readonly<{
    queryClient: QueryClient;
    datasetIds: readonly Dataset.Id[];
  }>,
): boolean {
  const { queryClient, datasetIds } = options;
  const targetSet = new Set<Dataset.Id>(datasetIds);
  return queryClient
    .getQueryCache()
    .findAll({ queryKey: [FOUND_CLIENT_PREFIX] })
    .some((foundQuery) => {
      if (foundQuery.getObserversCount() === 0) {
        return false;
      }
      const proof = getProofForQuery(foundQuery);
      return (
        proof !== undefined &&
        targetSet.has(proof.datasetId) &&
        isObserverProofCurrentForQuery({
          queryClient,
          query: foundQuery,
          kind: "found",
          datasetId: proof.datasetId,
        })
      );
    });
}

function _isUnobservedValidBindingGc(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    datasetIds: readonly Dataset.Id[];
  }>,
): boolean {
  const { queryClient, query, datasetIds } = options;
  const proof = getProofForQuery(query);
  if (
    query.getObserversCount() > 0 ||
    query.state.isInvalidated ||
    query.state.status !== "success" ||
    proof === undefined ||
    proof.kind !== "binding" ||
    proof.dataUpdateCount !== query.state.dataUpdateCount ||
    query.state.data !== proof.snapshotValue ||
    !isProofScopeAndEpochsCurrent(proof)
  ) {
    return false;
  }
  return _hasMountedVerifiedFoundQuery({ queryClient, datasetIds });
}

function _onLocationQueryRemoved(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
  }>,
): void {
  const { queryClient, query, kind } = options;
  const datasetIds = _getAffectedDatasetIds(query);
  if (
    kind === "binding" &&
    _isUnobservedValidBindingGc({ queryClient, query, datasetIds })
  ) {
    clearAllMetadataForQuery(query);
    return;
  }
  clearAllMetadataForQuery(query);
  _advanceEpochsAndInvalidate({
    datasetIds,
    kind,
    clearBothRequestSlots: false,
  });
}

function _onLocationQueryInvalidated(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
  }>,
): void {
  const { queryClient, query, kind } = options;
  const datasetIds = _getAffectedDatasetIds(query);
  _advanceEpochsAndInvalidate({
    datasetIds,
    kind,
    clearBothRequestSlots: true,
  });
  cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch: true });
  if (kind !== "binding") {
    return;
  }
  if (datasetIds.length === 0) {
    cancelAndRemoveFoundQueriesForDataset({ queryClient });
    return;
  }
  datasetIds.forEach((datasetId) => {
    cancelAndRemoveFoundQueriesForDataset({ queryClient, datasetId });
  });
}

function _onLocationQuerySuccess(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
    manual: boolean;
  }>,
): void {
  const { queryClient, query, kind, manual } = options;
  if (manual) {
    clearAllMetadataForQuery(query);
    return;
  }
  const existingProof = getProofForQuery(query);
  if (
    existingProof !== undefined &&
    existingProof.dataUpdateCount === query.state.dataUpdateCount &&
    query.state.data === existingProof.snapshotValue &&
    isObserverProofCurrentForQuery({ queryClient, query, kind })
  ) {
    return;
  }
  if (promotePendingPublicationIfValid({ queryClient, query }) === undefined) {
    cancelAndClearQueryData({
      query,
      markInvalidated: true,
      cancelFetch: false,
    });
  }
}

function _onLocationQueryUpdated(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
    action: Extract<QueryCacheNotifyEvent, { type: "updated" }>["action"];
  }>,
): void {
  const { queryClient, query, kind, action } = options;
  if (action.type === "invalidate") {
    _onLocationQueryInvalidated({ queryClient, query, kind });
  } else if (action.type === "success") {
    _onLocationQuerySuccess({
      queryClient,
      query,
      kind,
      manual: action.manual === true,
    });
  } else if (action.type === "error") {
    clearStaleDataOnQueryError(query);
  } else if (action.type === "setState") {
    _advanceEpochsAndInvalidate({
      datasetIds: _getAffectedDatasetIds(query),
      kind,
      clearBothRequestSlots: false,
    });
    cancelAndClearQueryData({
      query,
      markInvalidated: true,
      cancelFetch: false,
    });
  }
}

function _onObserverAdded(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
  }>,
): void {
  const { queryClient, query, kind } = options;
  if (
    query.state.data === undefined ||
    isObserverProofCurrentForQuery({ queryClient, query, kind })
  ) {
    return;
  }
  cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch: false });
}

function _onQueryCacheEvent(
  options: Readonly<{ queryClient: QueryClient; event: QueryCacheNotifyEvent }>,
): void {
  const { queryClient, event } = options;
  if (isInternalQueryUpdate(event.query)) {
    return;
  }
  const kind = getCatalogQueryKindFromKey(event.query.queryKey);
  if (kind === undefined) {
    return;
  }
  if (kind === "columns") {
    if (
      event.type === "removed" ||
      (event.type === "updated" && event.action.type === "invalidate")
    ) {
      _getAffectedDatasetIds(event.query).forEach(
        _invalidateProjectionForCacheEvent,
      );
    }
    return;
  }
  if (event.type === "removed") {
    _onLocationQueryRemoved({ queryClient, query: event.query, kind });
    return;
  }
  if (event.type === "observerAdded") {
    _onObserverAdded({ queryClient, query: event.query, kind });
    return;
  }
  if (event.type === "updated") {
    _onLocationQueryUpdated({
      queryClient,
      query: event.query,
      kind,
      action: event.action,
    });
  }
}

/** Attaches one weak QueryCache and scope observer per `QueryClient`. */
export function ensureLocationSnapshotCacheObserver(
  queryClient: QueryClient,
): void {
  _ensureScopeSubscription();
  if (observedQueryClients.has(queryClient)) {
    return;
  }
  const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
    _onQueryCacheEvent({ queryClient, event });
  });
  observedQueryClients.set(queryClient, unsubscribe);
}
