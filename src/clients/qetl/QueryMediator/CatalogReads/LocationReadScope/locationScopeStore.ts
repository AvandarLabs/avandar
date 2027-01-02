/**
 * Mutable session generation, per-dataset and per-workspace epoch maps,
 * listener registry, and dependency store backing `LocationReadScope`.
 */

import { isDesktop } from "$/platform/isDesktop";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type {
  LocationReadScopeEvent,
  LocationReadScopeListener,
  LocationReadScopeTestDependencies,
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
  tokenRefreshCount: number;
  workspaceAuthRevocationEpoch: number;
  authenticatedUserId: User.Id | undefined;
  lastAuthenticatedUserId: User.Id | undefined;
  authenticatedSessionId: string | undefined;
  isSignedOut: boolean;
  hasObservedNonInitialAuthEvent: boolean;
  currentPlatform: Platform | undefined;
  lastAdoptedSyncTransition: AdoptedSyncTransition | undefined;
};

const datasetEpochByDatasetId = new Map<Dataset.Id, number>();
const workspaceEpochByWorkspaceId = new Map<Workspace.Id, number>();
const datasetIdsByWorkspaceId = new Map<Workspace.Id, Set<Dataset.Id>>();
const listeners = new Set<LocationReadScopeListener>();
let catalogOnlyCacheTransitionDepth = 0;
let catalogOnlyCacheTransitionId = 0;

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
  tokenRefreshCount: 0,
  workspaceAuthRevocationEpoch: 0,
  authenticatedUserId: undefined,
  lastAuthenticatedUserId: undefined,
  authenticatedSessionId: undefined,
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

/** Updates the stored per-dataset revocation epoch. */
export function setDatasetEpoch(
  options: Readonly<{ datasetId: Dataset.Id; epoch: number }>,
): void {
  datasetEpochByDatasetId.set(options.datasetId, options.epoch);
}

/** Notes every dataset's epoch and returns a check that one is unchanged. */
export function captureDatasetEpochs(): (datasetId: Dataset.Id) => boolean {
  const noted = new Map(datasetEpochByDatasetId);
  return (datasetId) => {
    return datasetEpochByDatasetId.get(datasetId) === noted.get(datasetId);
  };
}

/** Returns the current per-workspace revocation epoch. */
export function getWorkspaceEpoch(workspaceId: Workspace.Id): number {
  return workspaceEpochByWorkspaceId.get(workspaceId) ?? 0;
}

/** Notes every workspace's epoch and returns a check that one is unchanged. */
export function captureWorkspaceEpochs(): (
  workspaceId: Workspace.Id,
) => boolean {
  const noted = new Map(workspaceEpochByWorkspaceId);
  return (workspaceId) => {
    return (
      workspaceEpochByWorkspaceId.get(workspaceId) === noted.get(workspaceId)
    );
  };
}

/** Advances and returns the per-workspace revocation epoch. */
export function advanceWorkspaceEpoch(workspaceId: Workspace.Id): number {
  const updatedEpoch = getWorkspaceEpoch(workspaceId) + 1;
  workspaceEpochByWorkspaceId.set(workspaceId, updatedEpoch);
  return updatedEpoch;
}

/** Lists datasets remembered under `workspaceId`. */
export function getWorkspaceDatasetIds(
  workspaceId: Workspace.Id,
): Dataset.Id[] {
  return Array.from(datasetIdsByWorkspaceId.get(workspaceId) ?? []);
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

/** Emits a `LocationReadScopeEvent` synchronously to every active listener. */
export function emitScopeEvent(event: LocationReadScopeEvent): void {
  listeners.forEach((listener) => {
    listener(event);
  });
}

/** Reports whether a catalog-only cache invalidation is currently running. */
export function isInCatalogOnlyCacheTransition(): boolean {
  return catalogOnlyCacheTransitionDepth > 0;
}

/** Returns the active catalog-only transition sequence ID, or undefined. */
export function getCatalogOnlyCacheTransitionId(): number | undefined {
  return catalogOnlyCacheTransitionDepth > 0
    ? catalogOnlyCacheTransitionId
    : undefined;
}

/** Runs `fn` while marking QueryCache notifications as catalog-only. */
export function runInCatalogOnlyCacheTransition<Result>(
  fn: () => Result,
): Result {
  if (catalogOnlyCacheTransitionDepth === 0) {
    catalogOnlyCacheTransitionId += 1;
  }
  catalogOnlyCacheTransitionDepth += 1;
  try {
    return fn();
  } finally {
    catalogOnlyCacheTransitionDepth -= 1;
  }
}

/** Resets all store state, epoch maps, and dependency overrides for tests. */
export function resetScopeStoreForTest(): void {
  Object.assign(scopeState, INITIAL_SCOPE_STATE);
  datasetEpochByDatasetId.clear();
  workspaceEpochByWorkspaceId.clear();
  datasetIdsByWorkspaceId.clear();
  catalogOnlyCacheTransitionDepth = 0;
  catalogOnlyCacheTransitionId = 0;
  dependencies = { ...defaultDependencies };
}
