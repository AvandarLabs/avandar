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
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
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
  LocationReadScopeTicket,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { QueryClient } from "@tanstack/react-query";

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
const capturedWorkspaceEpochByTicket = new WeakMap<
  LocationReadScopeTicket,
  number
>();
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

/** Records the workspace epoch captured when `ticket` was minted. */
export function recordCapturedTicketWorkspaceEpoch(
  ticket: LocationReadScopeTicket,
): void {
  capturedWorkspaceEpochByTicket.set(
    ticket,
    getWorkspaceEpoch(ticket.workspaceId),
  );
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

/** Validates that `ticket` still matches the active session and epochs. */
export function assertTicketCurrent(
  ticket: Readonly<LocationReadScopeTicket>,
): void {
  if (
    normalizeScopeId(ticket.userId) === undefined ||
    normalizeScopeId(ticket.workspaceId) === undefined ||
    normalizeScopeId(ticket.datasetId) === undefined
  ) {
    throw new LocationReadScopeError("missing-identity");
  }
  if (scopeState.isSignedOut) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (
    scopeState.authenticatedUserId !== undefined &&
    scopeState.authenticatedUserId !== ticket.userId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (ticket.sessionGeneration !== scopeState.sessionGeneration) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  const capturedWorkspaceEpoch = capturedWorkspaceEpochByTicket.get(ticket);
  if (
    capturedWorkspaceEpoch !== undefined &&
    capturedWorkspaceEpoch !== getWorkspaceEpoch(ticket.workspaceId)
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (ticket.datasetEpoch !== getDatasetEpoch(ticket.datasetId)) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  if (
    scopeState.currentPlatform !== undefined &&
    ticket.platform !== scopeState.currentPlatform
  ) {
    throw new LocationReadScopeError("platform-mismatch");
  }
}

/** Reports whether `ticket` still matches the active session and epochs. */
export function isTicketCurrent(
  ticket: Readonly<LocationReadScopeTicket>,
): boolean {
  try {
    assertTicketCurrent(ticket);
    return true;
  } catch {
    return false;
  }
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
  scopeState.sessionGeneration += 1;
  if (options.preserveAdoptedSyncTransition !== true) {
    scopeState.lastAdoptedSyncTransition = undefined;
  }
  cancelResetAndRemoveLocationQueries({
    queryClient: dependencies.queryClient,
    preserveAuthorizingDenial: options.preserveAuthorizingDenial === true,
  });
  if (options.invalidateAuthAndColumns) {
    cancelAndInvalidateAuthAndColumnQueries({
      queryClient: dependencies.queryClient,
      restartActiveFetching:
        !scopeState.isSignedOut &&
        scopeState.authenticatedUserId !== undefined &&
        (options.reason === "token-refreshed" ||
          options.reason === "reconnect"),
    });
  }
  invalidateAndQueueSessionCleanup({
    obsoleteGeneration,
    getDatasetEpoch,
    duckDbClient: dependencies.duckDbClient,
    onCleanupError: dependencies.onCleanupError,
  });
  _emit({
    scope: "session",
    reason: options.reason,
    sessionGeneration: scopeState.sessionGeneration,
    authenticatedUserId: scopeState.authenticatedUserId,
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
