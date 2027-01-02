/**
 * Session generation transitions, catalog-only reconnect and desktop mirror
 * refreshes, and dataset or workspace revocations backing `LocationReadScope`.
 */

import {
  getTrackedJoinedDatasetIds,
  invalidateAndQueueDatasetCleanup,
  invalidateAndQueueJoinedDatasetsCleanup,
  invalidateAndQueueSessionCleanup,
  invalidateAndQueueWorkspaceCleanup,
  resetPhysicalInvalidationForTest,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationPhysicalInvalidation";
import {
  cancelAndInvalidateAuthAndColumnQueries,
  cancelAndInvalidateWorkspaceAuthQueries,
  cancelResetAndRemoveLocationQueries,
  findStrandedLocationQueryKeys,
  getLocationQueryScope,
  invalidateCatalogQueriesOnReconnect,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import {
  advanceWorkspaceEpoch,
  emitScopeEvent,
  getDatasetEpoch,
  getScopeDependencies,
  getWorkspaceDatasetIds,
  resetScopeStoreForTest,
  runInCatalogOnlyCacheTransition,
  scopeState,
  setDatasetEpoch,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
import { outdatePendingRequestsOnRevocation } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/outdatedRefusals";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { LocationReadScopeSessionReason } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { QueryKey } from "@tanstack/react-query";

export {
  getCatalogOnlyCacheTransitionId,
  getDatasetEpoch,
  getScopeDependencies,
  getWorkspaceEpoch,
  isInCatalogOnlyCacheTransition,
  normalizeScopeId,
  rememberWorkspaceDataset,
  scopeState,
  setScopeDependencies,
  subscribeScopeListener,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
export type {
  AdoptedSyncTransition,
  LocationScopeDependencies,
  LocationScopeState,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";

function _isSameUserLiveRefresh(
  options: Readonly<{
    reason: LocationReadScopeSessionReason;
    invalidateAuthAndColumns: boolean;
  }>,
): boolean {
  return (
    options.invalidateAuthAndColumns &&
    !scopeState.isSignedOut &&
    scopeState.authenticatedUserId !== undefined &&
    (options.reason === "signed-in" || options.reason === "token-refreshed")
  );
}

function _cleanupSessionCaches(
  options: Readonly<{
    invalidateAuthAndColumns: boolean;
    preserveAuthorizingDenial: boolean;
    isSameUserRefresh: boolean;
  }>,
): QueryKey[] {
  const queryClient = getScopeDependencies().queryClient;
  const activeLocationKeys = cancelResetAndRemoveLocationQueries({
    queryClient,
    preserveAuthorizingDenial: options.preserveAuthorizingDenial,
  });
  if (options.invalidateAuthAndColumns) {
    cancelAndInvalidateAuthAndColumnQueries({
      queryClient,
      restartActiveFetching: options.isSameUserRefresh,
    });
  }
  return activeLocationKeys;
}

function _restartActiveLocationQueries(
  options: Readonly<{
    isSameUserRefresh: boolean;
    expectedGeneration: number;
    queryKeys: readonly QueryKey[];
  }>,
): void {
  if (
    !options.isSameUserRefresh ||
    scopeState.isSignedOut ||
    scopeState.sessionGeneration !== options.expectedGeneration
  ) {
    return;
  }
  const queryClient = getScopeDependencies().queryClient;
  options.queryKeys.forEach((queryKey) => {
    void queryClient.refetchQueries({
      queryKey,
      exact: true,
      type: "active",
    });
  });
}

function _snapshotAndAdvanceDatasetEpochs(
  options: Readonly<{
    snapshotDatasetIds: readonly Dataset.Id[];
    advanceDatasetIds: readonly Dataset.Id[];
  }>,
): (datasetId: Dataset.Id) => number {
  // Snapshot pre-increment dataset epochs BEFORE mutating so inside-lease
  // reload guards compare against the obsolete epoch, never the new epoch.
  const obsoleteEpochByDatasetId = new Map<Dataset.Id, number>(
    Array.from(new Set<Dataset.Id>(options.snapshotDatasetIds), (datasetId) => {
      return [datasetId, getDatasetEpoch(datasetId)] as const;
    }),
  );
  options.advanceDatasetIds.forEach((datasetId) => {
    setDatasetEpoch({
      datasetId,
      epoch: (obsoleteEpochByDatasetId.get(datasetId) ?? 0) + 1,
    });
  });
  return (datasetId) => {
    return (
      obsoleteEpochByDatasetId.get(datasetId) ?? getDatasetEpoch(datasetId)
    );
  };
}

function _snapshotAndAdvanceWorkspaceDatasetEpochs(
  workspaceDatasetIds: readonly Dataset.Id[],
): (datasetId: Dataset.Id) => number {
  return _snapshotAndAdvanceDatasetEpochs({
    snapshotDatasetIds: [
      ...workspaceDatasetIds,
      ...getTrackedJoinedDatasetIds(),
    ],
    advanceDatasetIds: workspaceDatasetIds,
  });
}

/** Advances session generation and triggers cache and DuckDB cleanup. */
export function advanceSessionGeneration(
  options: Readonly<{
    reason: LocationReadScopeSessionReason;
    invalidateAuthAndColumns: boolean;
    preserveAdoptedSyncTransition?: boolean;
    preserveAuthorizingDenial?: boolean;
  }>,
): number {
  const deps = getScopeDependencies();
  const obsoleteGeneration = scopeState.sessionGeneration;
  const nextGeneration = obsoleteGeneration + 1;
  scopeState.sessionGeneration = nextGeneration;
  outdatePendingRequestsOnRevocation(["session"]);
  if (options.preserveAdoptedSyncTransition !== true) {
    scopeState.lastAdoptedSyncTransition = undefined;
  }
  const isSameUserRefresh = _isSameUserLiveRefresh(options);
  const activeLocationKeys = _cleanupSessionCaches({
    invalidateAuthAndColumns: options.invalidateAuthAndColumns,
    preserveAuthorizingDenial: options.preserveAuthorizingDenial === true,
    isSameUserRefresh,
  });
  invalidateAndQueueSessionCleanup({
    obsoleteGeneration,
    getDatasetEpoch,
    duckDbClient: deps.duckDbClient,
    onCleanupError: deps.onCleanupError,
  });
  emitScopeEvent({
    scope: "session",
    reason: options.reason,
    sessionGeneration: nextGeneration,
    authenticatedUserId: scopeState.authenticatedUserId,
  });
  _restartActiveLocationQueries({
    isSameUserRefresh,
    expectedGeneration: nextGeneration,
    queryKeys: activeLocationKeys,
  });
  return scopeState.sessionGeneration;
}

/**
 * Refetches mounted location queries that an earlier failure or revocation
 * left empty and idle, without advancing the session generation or touching
 * loaded and in-flight queries. `applyScopeAuthChange` runs it when an auth
 * event repeats the current session.
 */
export function restartStrandedLocationQueries(): void {
  _restartActiveLocationQueries({
    isSameUserRefresh: true,
    expectedGeneration: scopeState.sessionGeneration,
    queryKeys: findStrandedLocationQueryKeys(
      getScopeDependencies().queryClient,
    ),
  });
}

/**
 * Invalidates cached location, auth, and column queries on browser reconnect
 * without incrementing session generation or cancelling unrelated ordinary
 * queries, then emits a catalog reconnect event and restarts active location
 * observers.
 */
export function revalidateCatalogOnReconnect(): void {
  if (scopeState.isSignedOut || scopeState.authenticatedUserId === undefined) {
    return;
  }
  const expectedGeneration = scopeState.sessionGeneration;
  const activeLocationKeys = runInCatalogOnlyCacheTransition(() => {
    return invalidateCatalogQueriesOnReconnect(
      getScopeDependencies().queryClient,
    );
  });
  emitScopeEvent({
    scope: "catalog",
    reason: "reconnect",
    sessionGeneration: expectedGeneration,
    authenticatedUserId: scopeState.authenticatedUserId,
  });
  _restartActiveLocationQueries({
    isSameUserRefresh: true,
    expectedGeneration,
    queryKeys: activeLocationKeys,
  });
}

/**
 * Clears location caches, invalidates auth and column queries, retires tracked
 * joined datasets while preserving ordinary unjoined views, emits a catalog
 * mirror-refresh event, and restarts active location observers.
 */
export function refreshDesktopLocationMirror(): void {
  if (scopeState.isSignedOut || scopeState.authenticatedUserId === undefined) {
    return;
  }
  const deps = getScopeDependencies();
  const expectedGeneration = scopeState.sessionGeneration;
  const joinedDatasetIds = getTrackedJoinedDatasetIds();
  const getObsoleteDatasetEpoch = _snapshotAndAdvanceDatasetEpochs({
    snapshotDatasetIds: joinedDatasetIds,
    advanceDatasetIds: joinedDatasetIds,
  });
  const activeLocationKeys = runInCatalogOnlyCacheTransition(() => {
    const locationKeys = cancelResetAndRemoveLocationQueries({
      queryClient: deps.queryClient,
    });
    cancelAndInvalidateAuthAndColumnQueries({
      queryClient: deps.queryClient,
      restartActiveFetching: true,
    });
    return locationKeys;
  });
  invalidateAndQueueJoinedDatasetsCleanup({
    datasetIds: joinedDatasetIds,
    obsoleteGeneration: expectedGeneration,
    getDatasetEpoch: getObsoleteDatasetEpoch,
    duckDbClient: deps.duckDbClient,
    onCleanupError: deps.onCleanupError,
  });
  emitScopeEvent({
    scope: "catalog",
    reason: "mirror-refresh",
    sessionGeneration: expectedGeneration,
    authenticatedUserId: scopeState.authenticatedUserId,
  });
  _restartActiveLocationQueries({
    isSameUserRefresh: true,
    expectedGeneration,
    queryKeys: activeLocationKeys,
  });
}

/** Revokes a dataset's scope, caches, projection, and queued cleanup. */
export function revokeDatasetScope(
  options: Readonly<{
    datasetId: Dataset.Id;
    reason: "revoke" | "relation-denied";
    preserveAuthorizingDenial?: boolean;
  }>,
): void {
  const { datasetId, reason } = options;
  const deps = getScopeDependencies();
  const obsoleteGeneration = scopeState.sessionGeneration;
  const obsoleteDatasetEpoch = getDatasetEpoch(datasetId);
  const nextEpoch = obsoleteDatasetEpoch + 1;
  setDatasetEpoch({ datasetId, epoch: nextEpoch });
  outdatePendingRequestsOnRevocation([datasetId]);
  cancelResetAndRemoveLocationQueries({
    queryClient: deps.queryClient,
    datasetId,
    preserveAuthorizingDenial:
      options.preserveAuthorizingDenial ?? reason === "relation-denied",
  });
  invalidateAndQueueDatasetCleanup({
    datasetId,
    obsoleteGeneration,
    obsoleteDatasetEpoch,
    duckDbClient: deps.duckDbClient,
    onCleanupError: deps.onCleanupError,
  });
  emitScopeEvent({
    scope: "dataset",
    reason,
    datasetId,
    sessionGeneration: scopeState.sessionGeneration,
    datasetEpoch: nextEpoch,
  });
}

/** Revokes dataset scopes, cache entries, and mediators for a workspace. */
export function revokeWorkspaceScope(
  workspaceId: Workspace.Id,
  options?: Readonly<{ preserveAuthorizingDenial?: boolean }>,
): void {
  const deps = getScopeDependencies();
  const obsoleteGeneration = scopeState.sessionGeneration;
  const nextWorkspaceEpoch = advanceWorkspaceEpoch(workspaceId);
  scopeState.workspaceAuthRevocationEpoch += 1;
  const workspaceDatasetIds = getWorkspaceDatasetIds(workspaceId);
  outdatePendingRequestsOnRevocation(workspaceDatasetIds);
  const getObsoleteDatasetEpoch =
    _snapshotAndAdvanceWorkspaceDatasetEpochs(workspaceDatasetIds);
  const workspaceDatasetIdSet = new Set<string>(workspaceDatasetIds);
  cancelResetAndRemoveLocationQueries({
    queryClient: deps.queryClient,
    preserveAuthorizingDenial: options?.preserveAuthorizingDenial === true,
    predicate: (query) => {
      const record = getLocationQueryScope(query);
      return (
        record === undefined ||
        record.ticket.workspaceId === workspaceId ||
        workspaceDatasetIdSet.has(record.ticket.datasetId)
      );
    },
  });
  cancelAndInvalidateWorkspaceAuthQueries(deps.queryClient);
  invalidateAndQueueWorkspaceCleanup({
    workspaceId,
    workspaceDatasetIds,
    obsoleteGeneration,
    getObsoleteDatasetEpoch,
    duckDbClient: deps.duckDbClient,
    onCleanupError: deps.onCleanupError,
  });
  emitScopeEvent({
    scope: "workspace",
    reason: "workspace-denied",
    workspaceId,
    sessionGeneration: scopeState.sessionGeneration,
    workspaceEpoch: nextWorkspaceEpoch,
  });
}

/** Resets all state and dependency overrides between tests. */
export function resetScopeStateForTest(): void {
  resetScopeStoreForTest();
  resetPhysicalInvalidationForTest();
  emitScopeEvent({
    scope: "session",
    reason: "revoke",
    sessionGeneration: scopeState.sessionGeneration,
    authenticatedUserId: undefined,
  });
}
