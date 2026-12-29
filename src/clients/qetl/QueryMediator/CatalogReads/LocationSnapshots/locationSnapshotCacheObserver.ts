/**
 * Observes TanStack `QueryCache` events (exact and prefix invalidation,
 * cancellation, removal, GC, manual writes, and observer mounts) and
 * `LocationReadScope` revocations to keep snapshot proofs and projections
 * synchronized with zero unbounded secondary caches.
 */

import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  advanceAllTrackedSnapshotEpochs,
  advanceDatasetFoundEpoch,
  advanceDatasetSnapshotEpoch,
  cancelAndClearQueryData,
  cancelAndRemoveFoundQueriesForDataset,
  clearAllMetadataForQuery,
  clearKnownBindingRevision,
  clearLatestRequestId,
  deletePendingPublication,
  getAllTrackedDatasetIds,
  getCatalogQueryKindFromKey,
  getDatasetFoundEpoch,
  getDatasetIdsFromQueryKey,
  getDatasetSnapshotEpoch,
  getKnownBindingRevision,
  getPendingPublication,
  getProofForQuery,
  invalidateLocationProjection,
  isInternalQueryUpdate,
  isLatestRequestId,
  setKnownBindingRevision,
  setProofForQuery,
  withInternalQueryUpdate,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  LocationSnapshotKind,
  LocationSnapshotProof,
  PendingLocationSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type {
  Query,
  QueryCacheNotifyEvent,
  QueryClient,
} from "@tanstack/react-query";

const observedQueryClients = new WeakMap<QueryClient, () => void>();
let scopeSubscribed = false;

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
    advanceAllTrackedSnapshotEpochs();
  });
}

function _getAffectedDatasetIds(query: Query): Dataset.Id[] {
  const proofDatasetId = getProofForQuery(query)?.datasetId;
  if (proofDatasetId !== undefined) {
    return [proofDatasetId];
  }
  const keyIds = getDatasetIdsFromQueryKey(query.queryKey);
  return keyIds.length > 0 ? keyIds : getAllTrackedDatasetIds();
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
    if (kind === "binding") {
      clearKnownBindingRevision(datasetId);
      advanceDatasetSnapshotEpoch(datasetId);
      if (clearBothRequestSlots) {
        clearLatestRequestId({ kind: "binding", datasetId });
      }
    }
    advanceDatasetFoundEpoch(datasetId);
    clearLatestRequestId({
      kind: clearBothRequestSlots ? "found" : kind,
      datasetId,
    });
    invalidateLocationProjection(datasetId);
  });
}

function _isProofScopeAndEpochsCurrent(proof: LocationSnapshotProof): boolean {
  const scopeCurrent =
    LocationReadScope.isCurrent({
      userId: proof.userId,
      workspaceId: proof.workspaceId,
      datasetId: proof.datasetId,
      sessionGeneration: proof.sessionGeneration,
      datasetEpoch: proof.datasetEpoch,
      platform: proof.platform,
    }) &&
    LocationReadScope.getWorkspaceEpoch(proof.workspaceId) ===
      proof.workspaceEpoch &&
    getDatasetSnapshotEpoch(proof.datasetId) === proof.snapshotEpoch;
  if (!scopeCurrent || proof.kind === "binding") {
    return scopeCurrent;
  }
  const knownRevision = getKnownBindingRevision(proof.datasetId);
  return (
    getDatasetFoundEpoch(proof.datasetId) === proof.foundEpoch &&
    (knownRevision === undefined || knownRevision === proof.bindingRevision)
  );
}

/** Reports whether a cached Query carries a valid proof for the active session. */
export function isObserverProofCurrentForQuery(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    kind: LocationSnapshotKind;
    datasetId?: Dataset.Id;
  }>,
): boolean {
  const { queryClient, query, kind, datasetId } = options;
  if (LocationReadScope.isSignedOut() || query.state.isInvalidated) {
    return false;
  }
  const proof = getProofForQuery(query);
  if (
    proof === undefined ||
    proof.kind !== kind ||
    proof.dataUpdateCount !== query.state.dataUpdateCount ||
    query.state.status !== "success" ||
    query.state.data !== proof.snapshotValue ||
    (datasetId !== undefined && proof.datasetId !== datasetId) ||
    queryClient.getQueryCache().find({ queryKey: query.queryKey }) !== query
  ) {
    return false;
  }
  return _isProofScopeAndEpochsCurrent(proof);
}

function _isPendingPublicationCurrent(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    pending: PendingLocationSnapshot;
  }>,
): boolean {
  const { queryClient, query, pending } = options;
  const { ticket, kind } = pending;
  const knownRevision = getKnownBindingRevision(ticket.datasetId);
  return (
    queryClient.getQueryCache().find({ queryKey: query.queryKey }) === query &&
    LocationReadScope.isCurrent(ticket) &&
    LocationReadScope.getWorkspaceEpoch(ticket.workspaceId) ===
      pending.workspaceEpoch &&
    getDatasetSnapshotEpoch(ticket.datasetId) === pending.snapshotEpoch &&
    (kind === "binding" ||
      (getDatasetFoundEpoch(ticket.datasetId) === pending.foundEpoch &&
        (knownRevision === undefined ||
          knownRevision === pending.bindingRevision))) &&
    isLatestRequestId({
      kind,
      datasetId: ticket.datasetId,
      requestId: pending.requestId,
    }) &&
    query.state.status === "success" &&
    query.state.data === pending.snapshotValue
  );
}

function _buildProofFromPending(
  options: Readonly<{ query: Query; pending: PendingLocationSnapshot }>,
): LocationSnapshotProof {
  const { query, pending } = options;
  const { userId, workspaceId, datasetId, sessionGeneration, datasetEpoch, platform } =
    pending.ticket;
  return {
    kind: pending.kind,
    userId,
    workspaceId,
    datasetId,
    sessionGeneration,
    workspaceEpoch: pending.workspaceEpoch,
    datasetEpoch,
    snapshotEpoch: pending.snapshotEpoch,
    foundEpoch: pending.foundEpoch,
    platform,
    bindingRevision: pending.bindingRevision,
    dataUpdateCount: query.state.dataUpdateCount,
    requestId: pending.requestId,
    snapshotValue: pending.snapshotValue,
  };
}

/**
 * Promotes a staged pending publication into a live `LocationSnapshotProof`
 * synchronously when `query.setData` completes and every guard still holds.
 */
export function promotePendingPublicationIfValid(
  options: Readonly<{ queryClient: QueryClient; query: Query }>,
): LocationSnapshotProof | undefined {
  const { queryClient, query } = options;
  const pending = getPendingPublication(query);
  if (pending === undefined) {
    return undefined;
  }
  deletePendingPublication(query);
  if (!_isPendingPublicationCurrent({ queryClient, query, pending })) {
    return undefined;
  }
  const proof = _buildProofFromPending({ query, pending });
  setProofForQuery({ query, proof });
  LocationReadScope.recordQueryScope({
    query,
    ticket: pending.ticket,
    dataUpdateCount: query.state.dataUpdateCount,
  });
  if (pending.kind === "binding") {
    setKnownBindingRevision({
      datasetId: pending.ticket.datasetId,
      revision: pending.bindingRevision,
    });
  }
  return proof;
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
  _advanceEpochsAndInvalidate({ datasetIds, kind, clearBothRequestSlots: true });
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
    cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch: false });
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
    cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch: false });
  } else if (action.type === "setState") {
    _advanceEpochsAndInvalidate({
      datasetIds: _getAffectedDatasetIds(query),
      kind,
      clearBothRequestSlots: false,
    });
    cancelAndClearQueryData({ query, markInvalidated: true, cancelFetch: false });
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
  clearAllMetadataForQuery(query);
  withInternalQueryUpdate(query, () => {
    query.setState({
      ...query.state,
      data: undefined,
      dataUpdatedAt: 0,
      status: "pending",
      isInvalidated: true,
    });
  });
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
      _getAffectedDatasetIds(event.query).forEach(invalidateLocationProjection);
    }
    return;
  }
  if (event.type === "removed") {
    const datasetIds = _getAffectedDatasetIds(event.query);
    clearAllMetadataForQuery(event.query);
    _advanceEpochsAndInvalidate({ datasetIds, kind, clearBothRequestSlots: false });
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
