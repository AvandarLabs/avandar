import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScopeError";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeTicket,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope.types";
import type { AdoptedSyncTransition } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";

/** Callbacks passed from `LocationReadScope` to avoid circular imports. */
export type AuthorizeDatasetReadCallbacks = Readonly<{
  capture: (
    options: Readonly<{
      userId: User.Id;
      workspaceId: Workspace.Id;
      datasetId: Dataset.Id;
      platform: Platform;
    }>,
  ) => LocationReadScopeTicket;
  defaultWaitForPlatform: () => Promise<Platform>;
  getAuthenticatedUserId: () => User.Id | undefined;
  getDatasetEpoch: (datasetId: Dataset.Id) => number;
  getLastAdoptedSyncTransition: () => AdoptedSyncTransition | undefined;
  getSessionGeneration: () => number;
  getSignOutSequence: () => number;
  getWorkspaceEpoch: (workspaceId: Workspace.Id) => number;
  isSignedOut: () => boolean;
  recordPlatform: (platform: Platform) => void;
  revokeDatasetForDenial: (datasetId: Dataset.Id) => void;
  revokeSessionForDenial: () => void;
  revokeWorkspace: (workspaceId: Workspace.Id) => void;
}>;

type EpochGuard = Readonly<{
  callbacks: AuthorizeDatasetReadCallbacks;
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;
  expectedGeneration: number;
  expectedWorkspaceEpoch: number;
  expectedDatasetEpoch: number;
  expectedSignOutSequence: number;
  expectedUserId?: User.Id;
}>;

function _assertScopeEpochUnchanged(guard: EpochGuard): void {
  const { callbacks } = guard;
  if (
    callbacks.isSignedOut() ||
    callbacks.getSignOutSequence() !== guard.expectedSignOutSequence
  ) {
    throw new LocationReadScopeError("not-authenticated");
  }
  const currentUserId = callbacks.getAuthenticatedUserId();
  if (
    guard.expectedUserId !== undefined &&
    currentUserId !== undefined &&
    currentUserId !== guard.expectedUserId
  ) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (callbacks.getSessionGeneration() !== guard.expectedGeneration) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    callbacks.getWorkspaceEpoch(guard.workspaceId) !==
    guard.expectedWorkspaceEpoch
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (
    callbacks.getDatasetEpoch(guard.datasetId) !== guard.expectedDatasetEpoch
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

async function _loadMembershipChecker(
  authorizeOptions: AuthorizeDatasetReadOptions,
) {
  if (authorizeOptions.assertMembershipFn !== undefined) {
    return authorizeOptions.assertMembershipFn;
  }
  return (
    await import("@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership")
  ).assertWorkspaceMembership;
}

function _rethrowMembershipDenial(
  options: Readonly<{
    error: unknown;
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id;
    callbacks: AuthorizeDatasetReadCallbacks;
  }>,
): never {
  if (options.error instanceof WorkspaceMembershipDeniedError) {
    if (options.error.code === "not-a-member") {
      options.callbacks.revokeWorkspace(options.workspaceId);
      options.callbacks.revokeDatasetForDenial(options.datasetId);
    } else {
      options.callbacks.revokeSessionForDenial();
    }
  }
  throw options.error;
}

function _resolveEffectiveGeneration(
  options: Readonly<{ guard: EpochGuard; userId: User.Id }>,
): number {
  const { guard, userId } = options;
  const currentGen = guard.callbacks.getSessionGeneration();
  const adoptedTransition = guard.callbacks.getLastAdoptedSyncTransition();
  const adopted =
    guard.callbacks.getSignOutSequence() === guard.expectedSignOutSequence &&
    adoptedTransition !== undefined &&
    adoptedTransition.fromGeneration === guard.expectedGeneration &&
    adoptedTransition.toGeneration === currentGen &&
    currentGen === guard.expectedGeneration + 1 &&
    guard.callbacks.getAuthenticatedUserId() === userId;
  return adopted ? currentGen : guard.expectedGeneration;
}

async function _authorizeMembershipStep(
  options: Readonly<{
    authorizeOptions: AuthorizeDatasetReadOptions;
    guard: EpochGuard;
  }>,
): Promise<{ userId: User.Id; effectiveGeneration: number }> {
  const { authorizeOptions, guard } = options;
  if (authorizeOptions.verifiedUserId !== undefined) {
    _assertScopeEpochUnchanged({
      ...guard,
      expectedUserId: authorizeOptions.verifiedUserId,
    });
    return {
      userId: authorizeOptions.verifiedUserId,
      effectiveGeneration: guard.expectedGeneration,
    };
  }
  const assertMembership = await _loadMembershipChecker(authorizeOptions);
  _assertScopeEpochUnchanged(guard);
  try {
    const userId = await assertMembership({
      workspaceId: authorizeOptions.workspaceId,
    });
    const effectiveGeneration = _resolveEffectiveGeneration({ guard, userId });
    _assertScopeEpochUnchanged({
      ...guard,
      expectedGeneration: effectiveGeneration,
      expectedUserId: userId,
    });
    return { userId, effectiveGeneration };
  } catch (error) {
    _rethrowMembershipDenial({
      error,
      workspaceId: authorizeOptions.workspaceId,
      datasetId: authorizeOptions.datasetId,
      callbacks: guard.callbacks,
    });
  }
}

async function _loadRelationsChecker(
  authorizeOptions: AuthorizeDatasetReadOptions,
) {
  if (authorizeOptions.assertRelationsFn !== undefined) {
    return authorizeOptions.assertRelationsFn;
  }
  return (
    await import("@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations")
  ).assertWorkspaceRelations;
}

async function _authorizeRelationsStep(
  options: Readonly<{
    authorizeOptions: AuthorizeDatasetReadOptions;
    guard: EpochGuard;
  }>,
): Promise<void> {
  const { authorizeOptions, guard } = options;
  const verified = authorizeOptions.verifiedRelationForRequest;
  if (
    verified !== undefined &&
    verified.workspaceId === authorizeOptions.workspaceId &&
    verified.datasetId === authorizeOptions.datasetId &&
    verified.sessionGeneration === guard.expectedGeneration
  ) {
    _assertScopeEpochUnchanged(guard);
    return;
  }
  const assertRelations = await _loadRelationsChecker(authorizeOptions);
  _assertScopeEpochUnchanged(guard);
  try {
    await assertRelations({
      workspaceId: authorizeOptions.workspaceId,
      referencedDatasetIds: [authorizeOptions.datasetId],
    });
  } catch (error) {
    if (error instanceof WorkspaceRelationsDeniedError) {
      guard.callbacks.revokeDatasetForDenial(authorizeOptions.datasetId);
    }
    throw error;
  }
  _assertScopeEpochUnchanged(guard);
}

/**
 * Authorizes a single dataset location read for `LocationReadScope`.
 *
 * Waits for platform readiness, verifies workspace membership and per-dataset
 * relation access, guards every await against session, workspace, or dataset
 * epoch advances, and revokes affected scopes on authorization denial.
 */
export async function authorizeLocationDatasetRead(
  options: Readonly<{
    authorizeOptions: AuthorizeDatasetReadOptions;
    callbacks: AuthorizeDatasetReadCallbacks;
  }>,
): Promise<LocationReadScopeTicket> {
  const { authorizeOptions, callbacks } = options;
  const initialGuard: EpochGuard = {
    callbacks,
    workspaceId: authorizeOptions.workspaceId,
    datasetId: authorizeOptions.datasetId,
    expectedGeneration: callbacks.getSessionGeneration(),
    expectedWorkspaceEpoch: callbacks.getWorkspaceEpoch(
      authorizeOptions.workspaceId,
    ),
    expectedDatasetEpoch: callbacks.getDatasetEpoch(authorizeOptions.datasetId),
    expectedSignOutSequence: callbacks.getSignOutSequence(),
  };
  const platformWaiter =
    authorizeOptions.waitForPlatformFn ?? callbacks.defaultWaitForPlatform;
  const platform = await platformWaiter();
  callbacks.recordPlatform(platform);
  _assertScopeEpochUnchanged(initialGuard);

  const { userId, effectiveGeneration } = await _authorizeMembershipStep({
    authorizeOptions,
    guard: initialGuard,
  });
  const activeGuard: EpochGuard = {
    ...initialGuard,
    expectedGeneration: effectiveGeneration,
    expectedUserId: userId,
  };
  await _authorizeRelationsStep({ authorizeOptions, guard: activeGuard });

  const ticket = callbacks.capture({
    userId,
    workspaceId: authorizeOptions.workspaceId,
    datasetId: authorizeOptions.datasetId,
    platform,
  });
  _assertScopeEpochUnchanged(activeGuard);
  return ticket;
}
