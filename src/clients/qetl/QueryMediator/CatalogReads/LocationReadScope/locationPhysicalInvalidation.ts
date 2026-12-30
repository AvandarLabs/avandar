/**
 * Tracks datasets with joined location views in DuckDB, invalidates
 * projections and coordinator ownership immediately on revocation, and queues
 * lease-first generation-guarded physical cleanup after active leases yield.
 */

import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  cleanupTrackedLocationLookups,
  getTrackedLocationLookupDatasetIds,
  hasTrackedLocationLookup,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type {
  CleanupErrorCallback,
  FinalizeDropOptions,
  InvalidateDatasetCleanupOptions,
  InvalidateJoinedDatasetsCleanupOptions,
  InvalidateWorkspaceCleanupOptions,
  QueuedCleanupOptions,
  QueueJoinedDatasetCleanupsOptions,
  ReloadCheckOptions,
  TrackedJoinedDatasetRecord,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationPhysicalInvalidation.types";

const joinedDatasetsById = new Map<Dataset.Id, TrackedJoinedDatasetRecord>();
const revocationSeqByDatasetId = new Map<Dataset.Id, number>();
const failedDropDatasetIds = new Set<Dataset.Id>();
const pendingCleanups = new Set<Promise<void>>();
let joinedLoadSequence = 0;

function _nextRevocationSeq(datasetId: Dataset.Id): number {
  const nextSeq = (revocationSeqByDatasetId.get(datasetId) ?? 0) + 1;
  revocationSeqByDatasetId.set(datasetId, nextSeq);
  return nextSeq;
}

function _wasReloadedAfterRevocation(options: ReloadCheckOptions): boolean {
  const current = joinedDatasetsById.get(options.datasetId);
  if (current === undefined) {
    return false;
  }
  if (current.loadedSessionGeneration > options.obsoleteGeneration) {
    return true;
  }
  if (options.scope === "joined" && current.loadSeq > options.obsoleteLoadSeq) {
    return true;
  }
  return (
    options.scope !== "session" &&
    current.loadedSessionGeneration === options.obsoleteGeneration &&
    current.loadedDatasetEpoch > options.obsoleteDatasetEpoch
  );
}

function _markDatasetInvalidIfNotPublic(datasetId: Dataset.Id): void {
  if (DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId)) {
    return;
  }
  QueryableRelationColumns.markReloadRequired(datasetId);
  DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(datasetId);
}

async function _dropObsoleteDatasetUnderLease(
  options: Readonly<{
    datasetId: Dataset.Id;
    datasetDuckDbLease: DatasetDuckDbLease;
    duckDbClient: Pick<DuckDbTableMethods, "dropTableViewAndFile">;
  }>,
): Promise<boolean> {
  if (hasTrackedLocationLookup(options.datasetId)) {
    await cleanupTrackedLocationLookups({
      client: options.duckDbClient,
      datasetIds: [options.datasetId],
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
    return true;
  }
  if (joinedDatasetsById.has(options.datasetId)) {
    await options.duckDbClient.dropTableViewAndFile({
      tableOrViewName: options.datasetId,
      datasetDuckDbLease: options.datasetDuckDbLease,
    });
    return true;
  }
  return false;
}

function _finalizeSuccessfulDrop(options: FinalizeDropOptions): void {
  failedDropDatasetIds.delete(options.datasetId);
  if (!_wasReloadedAfterRevocation(options)) {
    joinedDatasetsById.delete(options.datasetId);
  }
  if (
    revocationSeqByDatasetId.get(options.datasetId) !== options.revocationSeq
  ) {
    return;
  }
  QueryableRelationColumns.clearReloadRequired(options.datasetId);
  if (
    !DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(options.datasetId)
  ) {
    DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(options.datasetId);
  }
}

function _recordCleanupFailure(
  options: Readonly<{
    datasetId: Dataset.Id;
    error: unknown;
    onCleanupError?: CleanupErrorCallback;
  }>,
): void {
  failedDropDatasetIds.add(options.datasetId);
  _markDatasetInvalidIfNotPublic(options.datasetId);
  options.onCleanupError?.({
    datasetId: options.datasetId,
    error: options.error,
  });
}

async function _runLeasedDatasetCleanup(
  options: QueuedCleanupOptions &
    Readonly<{
      datasetDuckDbLease: DatasetDuckDbLease;
      revocationSeq: number;
    }>,
): Promise<void> {
  const { datasetId, datasetDuckDbLease, duckDbClient, onCleanupError } =
    options;
  // Lease-first ownership and generation guard: re-check inside the acquired
  // lease after any active work has yielded.
  if (DatasetDuckDbCoordinator.hasActivePublicSnapshotOwner(datasetId)) {
    QueryableRelationColumns.clearReloadRequired(datasetId);
    return;
  }
  if (_wasReloadedAfterRevocation(options)) {
    return;
  }
  try {
    const dropped = await _dropObsoleteDatasetUnderLease({
      datasetId,
      datasetDuckDbLease,
      duckDbClient,
    });
    if (dropped || !failedDropDatasetIds.has(datasetId)) {
      _finalizeSuccessfulDrop(options);
    }
  } catch (error: unknown) {
    // Record failure while holding the lease before queue slots release.
    if (!_wasReloadedAfterRevocation(options)) {
      _recordCleanupFailure({ datasetId, error, onCleanupError });
    }
  }
}

function _queueDatasetPhysicalCleanup(options: QueuedCleanupOptions): void {
  const { datasetId, onCleanupError } = options;
  const revocationSeq = _nextRevocationSeq(datasetId);

  const cleanupPromise =
    DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [datasetId],
      operation: async (datasetDuckDbLease) => {
        await _runLeasedDatasetCleanup({
          ...options,
          datasetDuckDbLease,
          revocationSeq,
        });
      },
    })
      .catch((error: unknown) => {
        // Unexpected lease-acquisition error before entering the operation.
        if (!_wasReloadedAfterRevocation(options)) {
          _recordCleanupFailure({ datasetId, error, onCleanupError });
        }
      })
      .finally(() => {
        pendingCleanups.delete(cleanupPromise);
      });

  pendingCleanups.add(cleanupPromise);
}

function _getObsoleteLoadSeq(datasetId: Dataset.Id): number {
  return joinedDatasetsById.get(datasetId)?.loadSeq ?? joinedLoadSequence;
}

function _queueJoinedDatasetCleanups(
  options: QueueJoinedDatasetCleanupsOptions,
): void {
  options.datasetIds.forEach((datasetId) => {
    _queueDatasetPhysicalCleanup({
      datasetId,
      scope: options.scope,
      obsoleteGeneration: options.obsoleteGeneration,
      obsoleteDatasetEpoch: options.getDatasetEpoch(datasetId),
      obsoleteLoadSeq: _getObsoleteLoadSeq(datasetId),
      duckDbClient: options.duckDbClient,
      onCleanupError: options.onCleanupError,
    });
  });
}

/** Records a dataset loaded with location views for later cleanup. */
export function trackJoinedDatasetLoad(
  options: Readonly<{
    datasetId: Dataset.Id;
    workspaceId: Workspace.Id | undefined;
    sessionGeneration: number;
    datasetEpoch: number;
  }>,
): void {
  failedDropDatasetIds.delete(options.datasetId);
  joinedLoadSequence += 1;
  joinedDatasetsById.set(
    options.datasetId,
    Object.freeze({
      workspaceId: options.workspaceId,
      loadedSessionGeneration: options.sessionGeneration,
      loadedDatasetEpoch: options.datasetEpoch,
      loadSeq: joinedLoadSequence,
    }),
  );
}

/** Stops tracking a dataset after an explicit unjoined reload or drop. */
export function untrackJoinedDatasetLoad(datasetId: Dataset.Id): void {
  joinedDatasetsById.delete(datasetId);
}

/** Lists every dataset currently tracked as having joined location views. */
export function getTrackedJoinedDatasetIds(): Dataset.Id[] {
  return Array.from(
    new Set<Dataset.Id>([
      ...joinedDatasetsById.keys(),
      ...(getTrackedLocationLookupDatasetIds() as Dataset.Id[]),
    ]),
  );
}

/**
 * Invalidates one dataset's projection and coordinator state immediately, then
 * queues leased physical cleanup if the dataset has joined views or lookups.
 */
export function invalidateAndQueueDatasetCleanup(
  options: InvalidateDatasetCleanupOptions,
): void {
  const { datasetId } = options;
  _markDatasetInvalidIfNotPublic(datasetId);
  if (
    !joinedDatasetsById.has(datasetId) &&
    !hasTrackedLocationLookup(datasetId)
  ) {
    return;
  }
  _queueDatasetPhysicalCleanup({
    ...options,
    scope: "dataset",
    obsoleteLoadSeq: _getObsoleteLoadSeq(datasetId),
  });
}

/**
 * Invalidates projections and queues leased cleanup strictly for tracked
 * joined datasets, leaving ordinary unjoined recorded tables untouched.
 */
export function invalidateAndQueueJoinedDatasetsCleanup(
  options: InvalidateJoinedDatasetsCleanupOptions,
): void {
  const joinedTargets = getTrackedJoinedDatasetIds();
  joinedTargets.forEach(_markDatasetInvalidIfNotPublic);
  _queueJoinedDatasetCleanups({
    ...options,
    datasetIds: joinedTargets,
    scope: "joined",
  });
}

/**
 * Invalidates every workspace-recorded projection and queues leased cleanup
 * for every tracked joined dataset when the authenticated session changes.
 */
export function invalidateAndQueueSessionCleanup(
  options: InvalidateJoinedDatasetsCleanupOptions,
): void {
  const joinedTargets = getTrackedJoinedDatasetIds();
  new Set<Dataset.Id>([
    ...joinedTargets,
    ...QueryableRelationColumns.getRecordedDatasetIds(),
  ]).forEach(_markDatasetInvalidIfNotPublic);
  _queueJoinedDatasetCleanups({
    ...options,
    datasetIds: joinedTargets,
    scope: "session",
  });
}

/**
 * Invalidates projections and queues leased cleanup for datasets attributed to
 * a denied workspace or lacking workspace attribution.
 */
export function invalidateAndQueueWorkspaceCleanup(
  options: InvalidateWorkspaceCleanupOptions,
): void {
  const matchingJoinedTargets = getTrackedJoinedDatasetIds().filter(
    (datasetId) => {
      const record = joinedDatasetsById.get(datasetId);
      return (
        record === undefined ||
        record.workspaceId === undefined ||
        record.workspaceId === options.workspaceId
      );
    },
  );
  new Set<Dataset.Id>([
    ...options.workspaceDatasetIds,
    ...matchingJoinedTargets,
  ]).forEach(_markDatasetInvalidIfNotPublic);
  _queueJoinedDatasetCleanups({
    datasetIds: matchingJoinedTargets,
    scope: "workspace",
    obsoleteGeneration: options.obsoleteGeneration,
    getDatasetEpoch: options.getObsoleteDatasetEpoch,
    duckDbClient: options.duckDbClient,
    onCleanupError: options.onCleanupError,
  });
}

/** Waits until all queued physical cleanup tasks settle. */
export async function flushPendingPhysicalCleanups(): Promise<void> {
  if (pendingCleanups.size === 0) {
    return;
  }
  await Promise.all(Array.from(pendingCleanups));
  if (pendingCleanups.size > 0) {
    await flushPendingPhysicalCleanups();
  }
}

/** Resets tracked physical invalidation state between unit tests. */
export function resetPhysicalInvalidationForTest(): void {
  joinedDatasetsById.clear();
  revocationSeqByDatasetId.clear();
  failedDropDatasetIds.clear();
  pendingCleanups.clear();
  joinedLoadSequence = 0;
}
