/**
 * Mutable session generation, per-dataset epoch, and listener/dependency state
 * backing `LocationReadScope`.
 */

import { isDesktop } from "$/platform/isDesktop";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import {
  getTrackedJoinedDatasetIds,
  invalidateAndQueueDatasetCleanup,
  invalidateAndQueueSessionCleanup,
  invalidateAndQueueWorkspaceCleanup,
  resetPhysicalInvalidationForTest,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationPhysicalInvalidation";
import {
  cancelAndInvalidateAuthAndColumnQueries,
  cancelAndInvalidateWorkspaceAuthQueries,
  cancelResetAndRemoveLocationQueries,
  getLocationQueryScope,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type {
  LocationReadScopeEvent,
  LocationReadScopeListener,
  LocationReadScopeSessionReason,
  LocationReadScopeTestDependencies,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** Runtime collaborator bundle used by `LocationReadScope`. */
export type LocationScopeDependencies = {
  queryClient: QueryClient;
  duckDbClient: Pick<DuckDbTableMethods, "dropTableViewAndFile">;
  waitForPlatform: () => Promise<Platform>;
  isDesktop: () => boolean;
  onCleanupError:
    | ((options: Readonly<{ datasetId: Dataset.Id; error: unknown }>) => void)
    | undefined;
};

/** Single-hop owner-sync transition eligible for adoption across an await. */
export type AdoptedSyncTransition = Readonly<{
  fromGeneration: number;
  toGeneration: number;
}>;

/** Internal generation and identity state tracked across the session. */
export type LocationScopeState = {
  sessionGeneration: number;
  signOutSequence: number;
  workspaceAuthRevocationEpoch: number;
  authenticatedUserId: User.Id | undefined;
  lastAuthenticatedUserId: User.Id | undefined;
  isSignedOut: boolean;
  hasObservedNonInitialAuthEvent: boolean;
  currentPlatform: Platform | undefined;
  lastAdoptedSyncTransition: AdoptedSyncTransition | undefined;
};

const datasetEpochByDatasetId = new Map<Dataset.Id, number>();
const workspaceEpochByWorkspaceId = new Map<Workspace.Id, number>();
const datasetIdsByWorkspaceId = new Map<Workspace.Id, Set<Dataset.Id>>();
const listeners = new Set<LocationReadScopeListener>();

const defaultDependencies: LocationScopeDependencies = {
  queryClient: AvaQueryClient,
  duckDbClient: DuckDbClient,
  waitForPlatform,
  isDesktop,
  onCleanupError: undefined,
};

const INITIAL_SCOPE_STATE: Readonly<LocationScopeState> = {
  sessionGeneration: 1,
  signOutSequence: 0,
  workspaceAuthRevocationEpoch: 0,
  authenticatedUserId: undefined,
  lastAuthenticatedUserId: undefined,
  isSignedOut: false,
  hasObservedNonInitialAuthEvent: false,
  currentPlatform: undefined,
  lastAdoptedSyncTransition: undefined,
};

/** Shared mutable state for `LocationReadScope`. */
export const scopeState: LocationScopeState = { ...INITIAL_SCOPE_STATE };

let dependencies: LocationScopeDependencies = { ...defaultDependencies };

/** Returns the active collaborator bundle (real defaults or test overrides). */
export function getScopeDependencies(): LocationScopeDependencies {
  return dependencies;
}

/** Overrides collaborators for deterministic tests. */
export function setScopeDependencies(
  overrides: LocationReadScopeTestDependencies,
): void {
  dependencies = {
    queryClient: overrides.queryClient ?? dependencies.queryClient,
    duckDbClient: overrides.duckDbClient ?? dependencies.duckDbClient,
    waitForPlatform: overrides.waitForPlatform ?? dependencies.waitForPlatform,
    isDesktop: overrides.isDesktop ?? dependencies.isDesktop,
    onCleanupError: overrides.onCleanupError ?? dependencies.onCleanupError,
  };
}

/** Normalizes a candidate identifier, returning undefined when blank. */
export function normalizeScopeId(
  value: string | null | undefined,
): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Returns the current per-dataset revocation epoch. */
export function getDatasetEpoch(datasetId: Dataset.Id): number {
  return datasetEpochByDatasetId.get(datasetId) ?? 0;
}

/** Returns the current per-workspace revocation epoch. */
export function getWorkspaceEpoch(workspaceId: Workspace.Id): number {
  return workspaceEpochByWorkspaceId.get(workspaceId) ?? 0;
}

/** Associates a dataset with a workspace for workspace-level revocation. */
export function rememberWorkspaceDataset(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: Dataset.Id }>,
): void {
  const { workspaceId, datasetId } = options;
  const existing = datasetIdsByWorkspaceId.get(workspaceId);
  if (existing !== undefined) {
    existing.add(datasetId);
    return;
  }
  datasetIdsByWorkspaceId.set(workspaceId, new Set([datasetId]));
}

/** Registers a synchronous revocation listener and returns an unsubscribe. */
export function subscribeScopeListener(
  listener: LocationReadScopeListener,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function _emit(event: LocationReadScopeEvent): void {
  listeners.forEach((listener) => {
    listener(event);
  });
}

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
    (options.reason === "signed-in" ||
      options.reason === "token-refreshed" ||
      options.reason === "reconnect")
  );
}

function _cleanupSessionCaches(
  options: Readonly<{
    invalidateAuthAndColumns: boolean;
    preserveAuthorizingDenial: boolean;
    isSameUserRefresh: boolean;
  }>,
): QueryKey[] {
  const activeLocationKeys = cancelResetAndRemoveLocationQueries({
    queryClient: dependencies.queryClient,
    preserveAuthorizingDenial: options.preserveAuthorizingDenial,
  });
  if (options.invalidateAuthAndColumns) {
    cancelAndInvalidateAuthAndColumnQueries({
      queryClient: dependencies.queryClient,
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
  options.queryKeys.forEach((queryKey) => {
    void dependencies.queryClient.refetchQueries({
      queryKey,
      exact: true,
      type: "active",
    });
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
  const obsoleteGeneration = scopeState.sessionGeneration;
  const nextGeneration = obsoleteGeneration + 1;
  scopeState.sessionGeneration = nextGeneration;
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
    duckDbClient: dependencies.duckDbClient,
    onCleanupError: dependencies.onCleanupError,
  });
  _emit({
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

/** Revokes a dataset's scope, caches, projection, and queued cleanup. */
export function revokeDatasetScope(
  options: Readonly<{
    datasetId: Dataset.Id;
    reason: "revoke" | "relation-denied";
    preserveAuthorizingDenial?: boolean;
  }>,
): void {
  const { datasetId, reason } = options;
  const obsoleteGeneration = scopeState.sessionGeneration;
  const obsoleteDatasetEpoch = getDatasetEpoch(datasetId);
  const nextEpoch = obsoleteDatasetEpoch + 1;
  datasetEpochByDatasetId.set(datasetId, nextEpoch);
  cancelResetAndRemoveLocationQueries({
    queryClient: dependencies.queryClient,
    datasetId,
    preserveAuthorizingDenial:
      options.preserveAuthorizingDenial ?? reason === "relation-denied",
  });
  invalidateAndQueueDatasetCleanup({
    datasetId,
    obsoleteGeneration,
    obsoleteDatasetEpoch,
    duckDbClient: dependencies.duckDbClient,
    onCleanupError: dependencies.onCleanupError,
  });
  _emit({
    scope: "dataset",
    reason,
    datasetId,
    sessionGeneration: scopeState.sessionGeneration,
    datasetEpoch: nextEpoch,
  });
}

function _snapshotAndAdvanceWorkspaceDatasetEpochs(
  workspaceDatasetIds: readonly Dataset.Id[],
): (datasetId: Dataset.Id) => number {
  // Snapshot pre-increment dataset epochs BEFORE mutating so inside-lease
  // reload guards compare against the obsolete epoch, never the new epoch.
  const obsoleteEpochByDatasetId = new Map<Dataset.Id, number>(
    Array.from(
      new Set<Dataset.Id>([
        ...workspaceDatasetIds,
        ...getTrackedJoinedDatasetIds(),
      ]),
      (datasetId) => {
        return [datasetId, getDatasetEpoch(datasetId)] as const;
      },
    ),
  );
  workspaceDatasetIds.forEach((datasetId) => {
    datasetEpochByDatasetId.set(
      datasetId,
      (obsoleteEpochByDatasetId.get(datasetId) ?? 0) + 1,
    );
  });
  return (datasetId) => {
    return (
      obsoleteEpochByDatasetId.get(datasetId) ?? getDatasetEpoch(datasetId)
    );
  };
}

/** Revokes dataset scopes, cache entries, and mediators for a workspace. */
export function revokeWorkspaceScope(
  workspaceId: Workspace.Id,
  options?: Readonly<{ preserveAuthorizingDenial?: boolean }>,
): void {
  const obsoleteGeneration = scopeState.sessionGeneration;
  const nextWorkspaceEpoch = getWorkspaceEpoch(workspaceId) + 1;
  workspaceEpochByWorkspaceId.set(workspaceId, nextWorkspaceEpoch);
  scopeState.workspaceAuthRevocationEpoch += 1;
  const workspaceDatasetIds = Array.from(
    datasetIdsByWorkspaceId.get(workspaceId) ?? [],
  );
  const getObsoleteDatasetEpoch =
    _snapshotAndAdvanceWorkspaceDatasetEpochs(workspaceDatasetIds);
  const workspaceDatasetIdSet = new Set<string>(workspaceDatasetIds);
  cancelResetAndRemoveLocationQueries({
    queryClient: dependencies.queryClient,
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
  cancelAndInvalidateWorkspaceAuthQueries(dependencies.queryClient);
  invalidateAndQueueWorkspaceCleanup({
    workspaceId,
    workspaceDatasetIds,
    obsoleteGeneration,
    getObsoleteDatasetEpoch,
    duckDbClient: dependencies.duckDbClient,
    onCleanupError: dependencies.onCleanupError,
  });
  _emit({
    scope: "workspace",
    reason: "workspace-denied",
    workspaceId,
    sessionGeneration: scopeState.sessionGeneration,
    workspaceEpoch: nextWorkspaceEpoch,
  });
}

/** Resets all state and dependency overrides between tests. */
export function resetScopeStateForTest(): void {
  Object.assign(scopeState, INITIAL_SCOPE_STATE);
  datasetEpochByDatasetId.clear();
  workspaceEpochByWorkspaceId.clear();
  datasetIdsByWorkspaceId.clear();
  dependencies = { ...defaultDependencies };
  resetPhysicalInvalidationForTest();
  _emit({
    scope: "session",
    reason: "revoke",
    sessionGeneration: scopeState.sessionGeneration,
    authenticatedUserId: undefined,
  });
}
