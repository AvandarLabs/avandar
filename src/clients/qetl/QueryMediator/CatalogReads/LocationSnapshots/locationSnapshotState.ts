/**
 * WeakMap-backed proof storage, per-dataset snapshot epochs, request IDs,
 * and query cleanup primitives backing `LocationSnapshots`.
 */

import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  InFlightLocationRequest,
  LocationSnapshotKind,
  LocationSnapshotProof,
  PendingLocationSnapshot,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

const BINDING_CLIENT_PREFIX = "DatasetGeocodingBindingClient";
const FOUND_CLIENT_PREFIX = "GeocodedAddressClient";
const COLUMN_CLIENT_PREFIX = "DatasetColumnClient";

const proofByQuery = new WeakMap<Query, LocationSnapshotProof>();
const pendingPublicationByQuery = new WeakMap<Query, PendingLocationSnapshot>();
const inFlightRequestByQuery = new WeakMap<Query, InFlightLocationRequest>();
const pendingAuthReverifyByQuery = new WeakSet<Query>();
const internalStateUpdates = new WeakSet<Query>();

const datasetSnapshotEpochById = new Map<Dataset.Id, number>();
const datasetFoundEpochById = new Map<Dataset.Id, number>();
const knownBindingRevisionByDatasetId = new Map<Dataset.Id, string | null>();
const latestRequestIdBySlot = new Map<string, number>();

let requestSequence = 0;

function _slotKey(
  options: Readonly<{ kind: LocationSnapshotKind; datasetId: Dataset.Id }>,
): string {
  return `${options.kind}:${options.datasetId}`;
}

/** Identifies whether a query key targets bindings, found rows, or columns. */
export function getCatalogQueryKindFromKey(
  queryKey: QueryKey,
): LocationSnapshotKind | "columns" | undefined {
  const root = queryKey[0];
  if (root === BINDING_CLIENT_PREFIX) {
    return "binding";
  }
  if (root === FOUND_CLIENT_PREFIX) {
    return "found";
  }
  return root === COLUMN_CLIENT_PREFIX ? "columns" : undefined;
}

/** Extracts dataset IDs explicitly named by a catalog query key, if any. */
export function getDatasetIdsFromQueryKey(queryKey: QueryKey): Dataset.Id[] {
  if (queryKey.length <= 2) {
    return [];
  }
  const params = queryKey[2];
  if (typeof params === "string" && params.trim().length > 0) {
    return [params as Dataset.Id];
  }
  if (typeof params !== "object" || params === null) {
    return [];
  }
  const record = params as Record<string, unknown>;
  if (typeof record.datasetId === "string" && record.datasetId.trim().length > 0) {
    return [record.datasetId as Dataset.Id];
  }
  const whereClause = record.where;
  if (typeof whereClause !== "object" || whereClause === null) {
    return [];
  }
  const datasetFilter = (whereClause as Record<string, unknown>).dataset_id;
  if (typeof datasetFilter !== "object" || datasetFilter === null) {
    return [];
  }
  const filterRecord = datasetFilter as Record<string, unknown>;
  if (typeof filterRecord.eq === "string") {
    return [filterRecord.eq as Dataset.Id];
  }
  if (Array.isArray(filterRecord.in)) {
    return filterRecord.in.filter((item): item is Dataset.Id => {
      return typeof item === "string" && item.trim().length > 0;
    });
  }
  return [];
}

/** Runs `fn` while marking `query` as undergoing internal snapshot cleanup. */
export function withInternalQueryUpdate(query: Query, fn: () => void): void {
  internalStateUpdates.add(query);
  try {
    fn();
  } finally {
    internalStateUpdates.delete(query);
  }
}

/** Reports whether `query` is inside an internal snapshot state update. */
export function isInternalQueryUpdate(query: Query): boolean {
  return internalStateUpdates.has(query);
}

/** Returns the current binding/settings snapshot epoch for `datasetId`. */
export function getDatasetSnapshotEpoch(datasetId: Dataset.Id): number {
  return datasetSnapshotEpochById.get(datasetId) ?? 0;
}

/** Advances and returns the binding/settings snapshot epoch for `datasetId`. */
export function advanceDatasetSnapshotEpoch(datasetId: Dataset.Id): number {
  const next = getDatasetSnapshotEpoch(datasetId) + 1;
  datasetSnapshotEpochById.set(datasetId, next);
  return next;
}

/** Returns the current found-locations snapshot epoch for `datasetId`. */
export function getDatasetFoundEpoch(datasetId: Dataset.Id): number {
  return datasetFoundEpochById.get(datasetId) ?? 0;
}

/** Advances and returns the found-locations snapshot epoch for `datasetId`. */
export function advanceDatasetFoundEpoch(datasetId: Dataset.Id): number {
  const next = getDatasetFoundEpoch(datasetId) + 1;
  datasetFoundEpochById.set(datasetId, next);
  return next;
}

/** Advances all tracked dataset epochs and clears revisions on broad revokes. */
export function advanceAllTrackedSnapshotEpochs(): void {
  const datasetIds = new Set<Dataset.Id>([
    ...datasetSnapshotEpochById.keys(),
    ...datasetFoundEpochById.keys(),
    ...knownBindingRevisionByDatasetId.keys(),
  ]);
  datasetIds.forEach((datasetId) => {
    advanceDatasetSnapshotEpoch(datasetId);
    advanceDatasetFoundEpoch(datasetId);
  });
  knownBindingRevisionByDatasetId.clear();
  latestRequestIdBySlot.clear();
}

/** Allocates a monotonically increasing request ID for location reads. */
export function nextLocationRequestId(): number {
  requestSequence += 1;
  return requestSequence;
}

/** Records `requestId` as the latest request watermark for `(kind, datasetId)`. */
export function setLatestRequestId(
  options: Readonly<{
    kind: LocationSnapshotKind;
    datasetId: Dataset.Id;
    requestId: number;
  }>,
): void {
  latestRequestIdBySlot.set(_slotKey(options), options.requestId);
}

/** Reports whether `requestId` still matches the latest request watermark. */
export function isLatestRequestId(
  options: Readonly<{
    kind: LocationSnapshotKind;
    datasetId: Dataset.Id;
    requestId: number;
  }>,
): boolean {
  return latestRequestIdBySlot.get(_slotKey(options)) === options.requestId;
}

/** Clears any recorded active request ID for `(kind, datasetId)`. */
export function clearLatestRequestId(
  options: Readonly<{ kind: LocationSnapshotKind; datasetId: Dataset.Id }>,
): void {
  latestRequestIdBySlot.delete(_slotKey(options));
}

/** Returns the binding revision currently cached for `datasetId`, if any. */
export function getKnownBindingRevision(
  datasetId: Dataset.Id,
): string | null | undefined {
  return knownBindingRevisionByDatasetId.get(datasetId);
}

/** Records the current binding revision for an active cached binding Query. */
export function setKnownBindingRevision(
  options: Readonly<{ datasetId: Dataset.Id; revision: string | null }>,
): void {
  knownBindingRevisionByDatasetId.set(options.datasetId, options.revision);
}

/** Drops the tracked binding revision when a binding Query is cleared/evicted. */
export function clearKnownBindingRevision(datasetId: Dataset.Id): void {
  knownBindingRevisionByDatasetId.delete(datasetId);
}

/** Lists every dataset ID currently tracked in snapshot state or projections. */
export function getAllTrackedDatasetIds(): Dataset.Id[] {
  return Array.from(
    new Set<Dataset.Id>([
      ...datasetSnapshotEpochById.keys(),
      ...datasetFoundEpochById.keys(),
      ...knownBindingRevisionByDatasetId.keys(),
      ...QueryableRelationColumns.getRecordedDatasetIds(),
    ]),
  );
}

/** Marks a dataset's DuckDB projection as needing reload unless publicly owned. */
export function invalidateLocationProjection(datasetId: Dataset.Id): void {
  if (DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId)) {
    return;
  }
  QueryableRelationColumns.markReloadRequired(datasetId);
}

/** Returns the stored snapshot proof for `query`, if any. */
export function getProofForQuery(
  query: Query,
): LocationSnapshotProof | undefined {
  return proofByQuery.get(query);
}

/** Stores a frozen snapshot proof on `query`. */
export function setProofForQuery(
  options: Readonly<{ query: Query; proof: LocationSnapshotProof }>,
): void {
  proofByQuery.set(options.query, Object.freeze(options.proof));
}

/** Clears proof, pending publication, in-flight state, and scope proof. */
export function clearAllMetadataForQuery(query: Query): void {
  proofByQuery.delete(query);
  pendingPublicationByQuery.delete(query);
  inFlightRequestByQuery.delete(query);
  pendingAuthReverifyByQuery.delete(query);
  LocationReadScope.clearQueryScope(query);
}

/** Reads the staged pending publication for `query`, if any. */
export function getPendingPublication(
  query: Query,
): PendingLocationSnapshot | undefined {
  return pendingPublicationByQuery.get(query);
}

/** Stages a pending snapshot publication on `query`. */
export function setPendingPublication(
  options: Readonly<{ query: Query; pending: PendingLocationSnapshot }>,
): void {
  pendingPublicationByQuery.set(options.query, Object.freeze(options.pending));
}

/** Deletes a staged pending publication from `query`. */
export function deletePendingPublication(query: Query): void {
  pendingPublicationByQuery.delete(query);
}

/** Reads the active in-flight request metadata for `query`, if any. */
export function getInFlightRequest(
  query: Query,
): InFlightLocationRequest | undefined {
  return inFlightRequestByQuery.get(query);
}

/** Records active in-flight request metadata on `query`. */
export function setInFlightRequest(
  options: Readonly<{ query: Query; request: InFlightLocationRequest }>,
): void {
  inFlightRequestByQuery.set(options.query, Object.freeze(options.request));
}

/** Deletes active in-flight request metadata from `query`. */
export function deleteInFlightRequest(query: Query): void {
  inFlightRequestByQuery.delete(query);
}

/** Marks that `query` needs auth verification even though its snapshot is fresh. */
export function markPendingAuthReverify(query: Query): void {
  pendingAuthReverifyByQuery.add(query);
}

/** Consumes and returns whether `query` was flagged for auth re-verification. */
export function consumePendingAuthReverify(query: Query): boolean {
  const hadFlag = pendingAuthReverifyByQuery.has(query);
  pendingAuthReverifyByQuery.delete(query);
  return hadFlag;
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

/** Cancels and removes matching found-location queries for `datasetId`. */
export function cancelAndRemoveFoundQueriesForDataset(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId?: Dataset.Id;
    preserveEmptyBootstrapFetch?: boolean;
  }>,
): void {
  const { queryClient, datasetId, preserveEmptyBootstrapFetch } = options;
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [FOUND_CLIENT_PREFIX] })
    .filter((query) => {
      if (
        preserveEmptyBootstrapFetch === true &&
        query.state.fetchStatus !== "idle" &&
        query.state.data === undefined &&
        inFlightRequestByQuery.get(query) === undefined
      ) {
        return false;
      }
      if (datasetId === undefined) {
        return true;
      }
      const keyIds = getDatasetIdsFromQueryKey(query.queryKey);
      const proofDatasetId = proofByQuery.get(query)?.datasetId;
      return (
        proofDatasetId === datasetId ||
        keyIds.length === 0 ||
        keyIds.includes(datasetId)
      );
    })
    .forEach((query) => {
      cancelResetAndRemoveLocationQuery({ queryClient, query });
    });
}

/** Resets all snapshot epoch and revision tracking between unit tests. */
export function resetLocationSnapshotStateForTest(): void {
  datasetSnapshotEpochById.clear();
  datasetFoundEpochById.clear();
  knownBindingRevisionByDatasetId.clear();
  latestRequestIdBySlot.clear();
  requestSequence = 0;
}
