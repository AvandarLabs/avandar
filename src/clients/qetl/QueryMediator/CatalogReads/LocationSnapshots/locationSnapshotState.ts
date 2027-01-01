/**
 * WeakMap-backed proof storage, per-dataset snapshot epochs, monotone request
 * watermarks, and builder-bootstrap tracking backing `LocationSnapshots`.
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
import type { Query, QueryKey } from "@tanstack/react-query";

const BINDING_CLIENT_PREFIX = "DatasetGeocodingBindingClient";
const FOUND_CLIENT_PREFIX = "GeocodedAddressClient";
const COLUMN_CLIENT_PREFIX = "DatasetColumnClient";

const proofByQuery = new WeakMap<Query, LocationSnapshotProof>();
const pendingPublicationByQuery = new WeakMap<Query, PendingLocationSnapshot>();
const inFlightRequestByQuery = new WeakMap<Query, InFlightLocationRequest>();
const explicitRefetchByQuery = new WeakMap<Query, boolean>();
const activeFoundBuilderBootstrapQueries = new WeakSet<Query>();
const internalStateUpdates = new WeakSet<Query>();

const datasetSnapshotEpochById = new Map<Dataset.Id, number>();
const datasetFoundEpochById = new Map<Dataset.Id, number>();
const knownBindingRevisionByDatasetId = new Map<Dataset.Id, string | null>();
const latestRequestIdBySlot = new Map<string, number>();
const latestBuilderAttemptIdBySlot = new Map<string, number>();

let requestSequence = 0;

type RequestSlotOptions = Readonly<{
  kind: LocationSnapshotKind;
  datasetId: Dataset.Id;
}>;

type RequestIdOptions = RequestSlotOptions & Readonly<{ requestId: number }>;

function _slotKey(options: RequestSlotOptions): string {
  return `${options.kind}:${options.datasetId}`;
}

function _getTrackedEpochAndRevisionIds(): Dataset.Id[] {
  return [
    ...datasetSnapshotEpochById.keys(),
    ...datasetFoundEpochById.keys(),
    ...knownBindingRevisionByDatasetId.keys(),
  ];
}

function _advanceEpochsAndResetTracking(
  options: Readonly<{
    datasetIds: ReadonlySet<Dataset.Id>;
    preserveUnboundRevisions: boolean;
  }>,
): void {
  const { datasetIds, preserveUnboundRevisions } = options;
  datasetIds.forEach((datasetId) => {
    datasetSnapshotEpochById.set(
      datasetId,
      (datasetSnapshotEpochById.get(datasetId) ?? 0) + 1,
    );
    datasetFoundEpochById.set(
      datasetId,
      (datasetFoundEpochById.get(datasetId) ?? 0) + 1,
    );
  });
  if (preserveUnboundRevisions) {
    datasetIds.forEach((datasetId) => {
      knownBindingRevisionByDatasetId.delete(datasetId);
    });
  } else {
    knownBindingRevisionByDatasetId.clear();
  }
  latestRequestIdBySlot.clear();
  latestBuilderAttemptIdBySlot.clear();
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
  if (
    typeof record.datasetId === "string" &&
    record.datasetId.trim().length > 0
  ) {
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
  const nextSnapshotEpoch = getDatasetSnapshotEpoch(datasetId) + 1;
  datasetSnapshotEpochById.set(datasetId, nextSnapshotEpoch);
  return nextSnapshotEpoch;
}

/** Returns the current found-locations snapshot epoch for `datasetId`. */
export function getDatasetFoundEpoch(datasetId: Dataset.Id): number {
  return datasetFoundEpochById.get(datasetId) ?? 0;
}

/** Advances and returns the found-locations snapshot epoch for `datasetId`. */
export function advanceDatasetFoundEpoch(datasetId: Dataset.Id): number {
  const nextFoundEpoch = getDatasetFoundEpoch(datasetId) + 1;
  datasetFoundEpochById.set(datasetId, nextFoundEpoch);
  return nextFoundEpoch;
}

/** Advances all tracked dataset epochs and clears revisions on revokes. */
export function advanceAllTrackedSnapshotEpochs(): void {
  _advanceEpochsAndResetTracking({
    datasetIds: new Set<Dataset.Id>(_getTrackedEpochAndRevisionIds()),
    preserveUnboundRevisions: false,
  });
}

/**
 * Advances epochs for bound, found-tracked, or joined datasets on catalog
 * reconnect/mirror-refresh. Unjoined datasets confirmed to have no settings
 * are left alone, whatever their epochs.
 */
export function advanceCatalogTransitionSnapshotEpochs(
  joinedDatasetIds: readonly Dataset.Id[],
): void {
  const targetIds = new Set<Dataset.Id>(joinedDatasetIds);
  _getTrackedEpochAndRevisionIds().forEach((id) => {
    const knownRevision = knownBindingRevisionByDatasetId.get(id);
    if (
      knownRevision !== null &&
      ((datasetSnapshotEpochById.get(id) ?? 0) > 0 ||
        (datasetFoundEpochById.get(id) ?? 0) > 0 ||
        knownRevision !== undefined)
    ) {
      targetIds.add(id);
    }
  });
  _advanceEpochsAndResetTracking({
    datasetIds: targetIds,
    preserveUnboundRevisions: true,
  });
}

/** Allocates a monotonically increasing request ID for location reads. */
export function nextLocationRequestId(): number {
  requestSequence += 1;
  return requestSequence;
}

/** Records `requestId` as the latest watermark for `(kind, datasetId)`. */
export function setLatestRequestId(options: RequestIdOptions): void {
  latestRequestIdBySlot.set(_slotKey(options), options.requestId);
}

/** Returns the latest recorded executor request ID for `(kind, datasetId)`. */
export function getLatestRequestId(
  options: RequestSlotOptions,
): number | undefined {
  return latestRequestIdBySlot.get(_slotKey(options));
}

/** Reports whether `requestId` still matches the latest request watermark. */
export function isLatestRequestId(options: RequestIdOptions): boolean {
  return latestRequestIdBySlot.get(_slotKey(options)) === options.requestId;
}

/** Records the latest pre-token builder attempt ID for `(kind, datasetId)`. */
export function setLatestBuilderAttemptId(options: RequestIdOptions): void {
  latestBuilderAttemptIdBySlot.set(_slotKey(options), options.requestId);
}

/** Returns the latest pre-token builder attempt ID for `(kind, datasetId)`. */
export function getLatestBuilderAttemptId(
  options: RequestSlotOptions,
): number | undefined {
  return latestBuilderAttemptIdBySlot.get(_slotKey(options));
}

/** Clears recorded active request and builder IDs for `(kind, datasetId)`. */
export function clearLatestRequestId(options: RequestSlotOptions): void {
  const key = _slotKey(options);
  latestRequestIdBySlot.delete(key);
  latestBuilderAttemptIdBySlot.delete(key);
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

/** Drops tracked binding revision when a binding Query clears or evicts. */
export function clearKnownBindingRevision(datasetId: Dataset.Id): void {
  knownBindingRevisionByDatasetId.delete(datasetId);
}

/** Lists every dataset ID tracked in snapshot state or projections. */
export function getAllTrackedDatasetIds(): Dataset.Id[] {
  return Array.from(
    new Set<Dataset.Id>([
      ..._getTrackedEpochAndRevisionIds(),
      ...QueryableRelationColumns.getRecordedDatasetIds(),
    ]),
  );
}

/** Marks a dataset's DuckDB projection stale unless publicly owned. */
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
  explicitRefetchByQuery.delete(query);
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

/** Records whether the next builder fetch on `query` is an explicit refetch. */
export function setExplicitRefetchForQuery(
  options: Readonly<{ query: Query; isExplicitRefetch: boolean }>,
): void {
  explicitRefetchByQuery.set(options.query, options.isExplicitRefetch);
}

/** Consumes whether the active builder fetch on `query` is explicit. */
export function consumeExplicitRefetchForQuery(query: Query): boolean {
  const isExplicitRefetch = explicitRefetchByQuery.get(query) === true;
  explicitRefetchByQuery.delete(query);
  return isExplicitRefetch;
}

/** Marks a found query while it resolves its binding inside a builder. */
export async function runWithFoundBuilderBootstrap<T>(
  options: Readonly<{ query: Query | undefined; run: () => Promise<T> }>,
): Promise<T> {
  if (options.query === undefined) {
    return await options.run();
  }
  activeFoundBuilderBootstrapQueries.add(options.query);
  try {
    return await options.run();
  } finally {
    activeFoundBuilderBootstrapQueries.delete(options.query);
  }
}

/** Reports whether `query` is bootstrapping its binding in a found builder. */
export function isActiveFoundBuilderBootstrapQuery(query: Query): boolean {
  return activeFoundBuilderBootstrapQueries.has(query);
}

/** Resets all snapshot epoch and revision tracking between unit tests. */
export function resetLocationSnapshotStateForTest(): void {
  datasetSnapshotEpochById.clear();
  datasetFoundEpochById.clear();
  knownBindingRevisionByDatasetId.clear();
  latestRequestIdBySlot.clear();
  latestBuilderAttemptIdBySlot.clear();
  requestSequence = 0;
}
