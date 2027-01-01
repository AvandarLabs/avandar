/**
 * Public types for `LocationReadScope` tickets, lifecycle events, listeners,
 * authorization options, and test dependency overrides.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { DuckDbTableMethods } from "@/clients/DuckDbClient/duckDbClientMethods.types";
import type { Query, QueryClient } from "@tanstack/react-query";

/**
 * Immutable ticket binding a dataset location read to an authenticated scope.
 */
export type LocationReadScopeTicket = Readonly<{
  userId: User.Id;
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
  sessionGeneration: number;
  datasetEpoch: number;
  platform: Platform;
}>;

/** Options refining how an auth event updates location read scopes. */
export type LocationReadScopeAuthChangeOptions = Readonly<{
  sessionId?: string;
  mirrorRefreshed?: boolean;
}>;

/** Reason a catalog revalidation ran without advancing session generation. */
export type LocationReadScopeCatalogReason = "reconnect" | "mirror-refresh";

/** Reason a session-wide location read scope generation advanced. */
export type LocationReadScopeSessionReason =
  | "revoke"
  | "signed-out"
  | "missing-identity"
  | "account-switch"
  | "signed-in"
  | "token-refreshed"
  | "initial-session";

/** Notification emitted synchronously when a location read scope changes. */
export type LocationReadScopeEvent =
  | Readonly<{
      scope: "session";
      reason: LocationReadScopeSessionReason;
      sessionGeneration: number;
      authenticatedUserId: User.Id | undefined;
    }>
  | Readonly<{
      scope: "catalog";
      reason: LocationReadScopeCatalogReason;
      sessionGeneration: number;
      authenticatedUserId: User.Id | undefined;
    }>
  | Readonly<{
      scope: "workspace";
      reason: "workspace-denied";
      workspaceId: Workspace.Id;
      sessionGeneration: number;
      workspaceEpoch: number;
    }>
  | Readonly<{
      scope: "dataset";
      reason: "revoke" | "relation-denied";
      datasetId: Dataset.Id;
      sessionGeneration: number;
      datasetEpoch: number;
    }>;

/**
 * Listener notified synchronously on scope revocations and auth transitions.
 */
export type LocationReadScopeListener = (event: LocationReadScopeEvent) => void;

/**
 * Inputs for authorizing one dataset location read against the active session.
 */
export type AuthorizeDatasetReadOptions = Readonly<{
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
  verifiedUserId?: User.Id;
  verifiedRelationForRequest?: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id;
    sessionGeneration: number;
  }>;
  waitForPlatformFn?: () => Promise<Platform>;
  assertMembershipFn?: (
    options: Readonly<{ workspaceId: Workspace.Id; userId?: User.Id }>,
  ) => Promise<User.Id>;
  assertRelationsFn?: (
    options: Readonly<{
      workspaceId: Workspace.Id;
      referencedDatasetIds: readonly string[];
    }>,
  ) => Promise<Dataset.Id[]>;
  queryClient?: QueryClient;
}>;

/** Inputs for verifying that a workspace entry stayed current across awaits. */
export type VerifyWorkspaceSessionEntryOptions = Readonly<{
  workspaceId: Workspace.Id;
  userId: User.Id;
  generationBefore: number;
  signOutSequenceBefore: number;
  workspaceEpochBefore: number;
}>;

/** Inputs for ending access after a read fails. */
export type RevokeAfterRefusedReadOptions = Readonly<{
  error: unknown;
  /** The datasets the read asked about. */
  datasetIds: readonly Dataset.Id[];
  /** Whether the access the read began under is still the access held now. */
  isScopeCurrent: () => boolean;
  /** The query running the read, kept so it reports this failure itself. */
  query?: Query;
}>;

/** Inputs for tracking a joined dataset loaded in DuckDB for cleanup. */
export type TrackJoinedDatasetOptions = Readonly<{
  datasetId: Dataset.Id;
  ticket?: LocationReadScopeTicket;
  workspaceId?: Workspace.Id;
  sessionGeneration?: number;
  datasetEpoch?: number;
}>;

/** Dependency overrides for deterministic unit tests in shared worker pools. */
export type LocationReadScopeTestDependencies = Readonly<{
  queryClient?: QueryClient;
  duckDbClient?: Pick<DuckDbTableMethods, "dropTableViewAndFile">;
  waitForPlatform?: () => Promise<Platform>;
  isDesktop?: () => boolean;
  onCleanupError?: (
    options: Readonly<{ datasetId: Dataset.Id; error: unknown }>,
  ) => void;
}>;
