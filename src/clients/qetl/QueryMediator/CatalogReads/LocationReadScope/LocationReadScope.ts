import { authorizeLocationDatasetRead } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/authorizeLocationDatasetRead";
import {
  flushPendingPhysicalCleanups,
  getTrackedJoinedDatasetIds,
  trackJoinedDatasetLoad,
  untrackJoinedDatasetLoad,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationPhysicalInvalidation";
import {
  clearLocationQueryScope,
  evictUnownedLocationEntry,
  getLocationQueryScope,
  hasMatchingLocationQueryScope,
  recordLocationQueryScope,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import {
  applyScopeAuthChange,
  syncScopeAuthenticatedUser,
  verifyWorkspaceSessionEntry,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeAuthTransitions";
import {
  advanceSessionGeneration,
  getDatasetEpoch,
  getScopeDependencies,
  getWorkspaceEpoch,
  normalizeScopeId,
  rememberWorkspaceDataset,
  resetScopeStateForTest,
  revalidateCatalogOnReconnect,
  revokeDatasetScope,
  revokeWorkspaceScope,
  scopeState,
  setScopeDependencies,
  subscribeScopeListener,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { getWorkspaceDatasetIds } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeStore";
import {
  assertTicketCurrent,
  isTicketCurrent,
  recordCapturedTicketWorkspaceEpoch,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeTicketHelpers";
import {
  captureCurrentScopeCheck,
  runRefusableRead,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/refusedReadRevocation";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeAuthChangeOptions,
  LocationReadScopeTestDependencies,
  LocationReadScopeTicket,
  TrackJoinedDatasetOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { AuthChangeEvent } from "@supabase/supabase-js";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

export { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
export type { LocationReadScopeErrorCode } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
export type { LocationQueryScopeRecord } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
export type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeAuthChangeOptions,
  LocationReadScopeCatalogReason,
  LocationReadScopeEvent,
  LocationReadScopeListener,
  LocationReadScopeSessionReason,
  LocationReadScopeTestDependencies,
  LocationReadScopeTicket,
  RefusableReadOptions,
  TrackJoinedDatasetOptions,
  VerifyWorkspaceSessionEntryOptions,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";

function _parseCaptureIds(
  options: Readonly<{
    userId: User.Id;
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id;
  }>,
): Readonly<{
  userId: User.Id;
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
}> {
  const userId = normalizeScopeId(options.userId) as User.Id | undefined;
  const workspaceId = normalizeScopeId(options.workspaceId) as
    | Workspace.Id
    | undefined;
  const datasetId = normalizeScopeId(options.datasetId) as
    | Dataset.Id
    | undefined;
  if (
    userId === undefined ||
    workspaceId === undefined ||
    datasetId === undefined
  ) {
    throw new LocationReadScopeError("missing-identity");
  }
  return { userId, workspaceId, datasetId };
}

function _captureTicket(
  options: Readonly<{
    userId: User.Id;
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id;
    platform?: Platform;
  }>,
): LocationReadScopeTicket {
  const { userId, workspaceId, datasetId } = _parseCaptureIds(options);
  if (scopeState.isSignedOut) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (
    scopeState.authenticatedUserId !== undefined &&
    scopeState.authenticatedUserId !== userId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  const platform =
    options.platform ??
    scopeState.currentPlatform ??
    (getScopeDependencies().isDesktop() ? "desktop" : "web");
  rememberWorkspaceDataset({ workspaceId, datasetId });
  const ticket = Object.freeze({
    userId,
    workspaceId,
    datasetId,
    sessionGeneration: scopeState.sessionGeneration,
    datasetEpoch: getDatasetEpoch(datasetId),
    platform,
  });
  recordCapturedTicketWorkspaceEpoch(ticket);
  return ticket;
}

const authorizeDatasetReadCallbacks = {
  capture: _captureTicket,
  defaultWaitForPlatform: () => {
    return getScopeDependencies().waitForPlatform();
  },
  getAuthenticatedUserId: () => {
    return scopeState.authenticatedUserId;
  },
  getDatasetEpoch,
  getLastAdoptedSyncTransition: () => {
    return scopeState.lastAdoptedSyncTransition;
  },
  getSessionGeneration: () => {
    return scopeState.sessionGeneration;
  },
  getSignOutSequence: () => {
    return scopeState.signOutSequence;
  },
  getWorkspaceEpoch,
  isSignedOut: () => {
    return scopeState.isSignedOut;
  },
  recordPlatform: (platform: Platform) => {
    scopeState.currentPlatform = platform;
  },
  revokeDatasetForDenial: (datasetId: Dataset.Id) => {
    revokeDatasetScope({ datasetId, reason: "relation-denied" });
  },
  revokeSessionForDenial: () => {
    advanceSessionGeneration({
      reason: "revoke",
      invalidateAuthAndColumns: true,
      preserveAuthorizingDenial: true,
    });
  },
  revokeWorkspace: (workspaceId: Workspace.Id) => {
    revokeWorkspaceScope(workspaceId, { preserveAuthorizingDenial: true });
  },
};

function _authorizeDatasetRead(
  authorizeOptions: AuthorizeDatasetReadOptions,
): Promise<LocationReadScopeTicket> {
  return runRefusableRead({
    datasetIds: [authorizeOptions.datasetId],
    read: () => {
      return authorizeLocationDatasetRead({
        authorizeOptions,
        callbacks: authorizeDatasetReadCallbacks,
      });
    },
  });
}

/**
 * Binds location catalog authorization, TanStack Query cache lifetime, and
 * DuckDB joined-view invalidation to the active authenticated session.
 *
 * Used by `useAuth`, `WorkspaceQuerySession`, `assertWorkspaceMembership`,
 * `assertWorkspaceRelations`, query runner policy, and location catalog
 * readers to capture immutable read tickets, revoke obsolete sessions or
 * datasets synchronously, and coordinate lease-safe DuckDB cleanup.
 */
export const LocationReadScope = {
  /**
   * Captures an immutable read ticket bound to the current session and epoch.
   */
  capture: _captureTicket,
  /** Throws `LocationReadScopeError` when `ticket` is no longer current. */
  assertCurrent: assertTicketCurrent,
  /** Reports whether `ticket` still matches the active session and epochs. */
  isCurrent: isTicketCurrent,
  /** Revokes one dataset when `datasetId` is given, or the entire session. */
  revoke: (datasetId?: Dataset.Id): void => {
    if (datasetId !== undefined) {
      revokeDatasetScope({ datasetId, reason: "revoke" });
      return;
    }
    advanceSessionGeneration({
      reason: "revoke",
      invalidateAuthAndColumns: false,
    });
  },
  /**
   * Captures the access a read with no ticket begins under and returns a check
   * of whether it still holds.
   */
  captureCurrentCheck: captureCurrentScopeCheck,
  /**
   * Runs a read, and revokes the session or the named datasets when the server
   * refuses it with HTTP 401 or 403.
   */
  runRefusableRead,
  /** Revokes all cached location scopes and mediators for a workspace. */
  revokeWorkspace: (workspaceId: Workspace.Id): void => {
    revokeWorkspaceScope(workspaceId);
  },
  /**
   * Advances scope generations on session changes and preserves ordinary
   * sessions across unchanged same-session auth notifications.
   */
  onAuthChange: (
    event: AuthChangeEvent,
    userId: User.Id | string | null | undefined,
    options?: LocationReadScopeAuthChangeOptions,
  ): void => {
    applyScopeAuthChange({ event, userId, authOptions: options });
  },
  /** Revalidates location, auth, and column caches on reconnect. */
  onReconnect: (): void => {
    revalidateCatalogOnReconnect();
  },
  /**
   * Authorizes a dataset location read after platform readiness with epoch
   * guards.
   */
  authorizeDatasetRead: _authorizeDatasetRead,
  /**
   * Verifies that no revocation or generation jump occurred across workspace
   * entry.
   */
  verifyWorkspaceSessionEntry,
  /**
   * Syncs the observed session user and invalidates stale caches on owner
   * change.
   */
  syncAuthenticatedUser: syncScopeAuthenticatedUser,
  /** Records the resolved runtime platform once `waitForPlatform` completes. */
  recordPlatform: (platform: Platform): void => {
    scopeState.currentPlatform = platform;
  },
  /** Returns the current monotonically increasing session generation. */
  getSessionGeneration: (): number => {
    return scopeState.sessionGeneration;
  },
  /** Returns the current sign-out sequence counter. */
  getSignOutSequence: (): number => {
    return scopeState.signOutSequence;
  },
  /** Returns the current per-workspace revocation epoch. */
  getWorkspaceEpoch,
  /** Returns the monotone epoch for workspace auth revocations. */
  getWorkspaceAuthRevocationEpoch: (): number => {
    return scopeState.workspaceAuthRevocationEpoch;
  },
  /** Returns the current per-dataset revocation epoch. */
  getDatasetEpoch,
  /**
   * Lists the workspace's datasets that location access was granted to. A read
   * of the whole workspace, which names no dataset, is refused for all of them.
   */
  getWorkspaceDatasetIds,
  /** Returns the currently authenticated user ID, if known. */
  getAuthenticatedUserId: (): User.Id | undefined => {
    return scopeState.authenticatedUserId;
  },
  /** Returns the last resolved runtime platform, if observed. */
  getCurrentPlatform: (): Platform | undefined => {
    return scopeState.currentPlatform;
  },
  /**
   * Reports whether the session is explicitly signed out or missing identity.
   */
  isSignedOut: (): boolean => {
    return scopeState.isSignedOut;
  },
  /** Subscribes to synchronous scope revocation and auth transition events. */
  subscribe: subscribeScopeListener,
  /**
   * Tracks a joined dataset loaded in DuckDB for lease-guarded revocation
   * cleanup.
   */
  trackJoinedDataset: (options: TrackJoinedDatasetOptions): void => {
    if (options.ticket !== undefined) {
      assertTicketCurrent(options.ticket);
    }
    const workspaceId = options.ticket?.workspaceId ?? options.workspaceId;
    if (workspaceId !== undefined) {
      rememberWorkspaceDataset({ workspaceId, datasetId: options.datasetId });
    }
    trackJoinedDatasetLoad({
      datasetId: options.datasetId,
      workspaceId,
      sessionGeneration:
        options.ticket?.sessionGeneration ??
        options.sessionGeneration ??
        scopeState.sessionGeneration,
      datasetEpoch:
        options.ticket?.datasetEpoch ??
        options.datasetEpoch ??
        getDatasetEpoch(options.datasetId),
    });
  },
  /** Removes a dataset from joined-location cleanup tracking. */
  untrackJoinedDataset: untrackJoinedDatasetLoad,
  /**
   * Returns every dataset ID currently tracked for physical location cleanup.
   */
  getTrackedJoinedDatasetIds,
  /**
   * Associates a verified scope ticket with a cached TanStack Query instance.
   */
  recordQueryScope: (
    options: Readonly<{
      query: Query;
      ticket: LocationReadScopeTicket;
      dataUpdateCount?: number;
    }>,
  ): void => {
    assertTicketCurrent(options.ticket);
    recordLocationQueryScope(options);
  },
  /** Returns the scope proof stored for a TanStack Query instance, if any. */
  getQueryScope: getLocationQueryScope,
  /**
   * Reports whether a cached Query carries a current proof matching `ticket`.
   */
  hasCurrentQueryScope: (
    options: Readonly<{ query: Query; ticket: LocationReadScopeTicket }>,
  ): boolean => {
    return hasMatchingLocationQueryScope({
      ...options,
      isTicketCurrent,
    });
  },
  /** Removes any stored scope proof from a TanStack Query instance. */
  clearQueryScope: clearLocationQueryScope,
  /**
   * Evicts a cached location entry if it lacks a current proof matching
   * `ticket`.
   */
  evictUnownedLocationEntry: (
    options: Readonly<{
      queryClient?: QueryClient;
      queryKey: QueryKey;
      ticket: LocationReadScopeTicket;
    }>,
  ): boolean => {
    return evictUnownedLocationEntry({
      queryClient: options.queryClient ?? getScopeDependencies().queryClient,
      queryKey: options.queryKey,
      ticket: options.ticket,
      isTicketCurrent,
    });
  },
  /** Awaits all queued physical DuckDB cleanups triggered by revocations. */
  flushPendingCleanups: flushPendingPhysicalCleanups,
  /** Overrides runtime collaborators for isolated or shared-pool unit tests. */
  setDependenciesForTest: (
    overrides: LocationReadScopeTestDependencies,
  ): void => {
    setScopeDependencies(overrides);
  },
  /** Resets all module state and dependency overrides between tests. */
  resetForTest: resetScopeStateForTest,
};
