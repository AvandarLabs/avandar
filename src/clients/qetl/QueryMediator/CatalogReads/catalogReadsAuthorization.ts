/**
 * Dataset-only authorization and original-fetch freshness helpers for
 * `CatalogReads` query builders and ticket-scoped readers: resolves workspace
 * via authenticated `DatasetClient.getById`, verifies returned dataset ID,
 * membership, and per-dataset relation access, and evaluates snapshot
 * freshness against original transport `fetchedAt`.
 */

import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { revokeDatasetScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { readNullableDatasetById } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeTicket,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query, QueryClient } from "@tanstack/react-query";

/** Authorization dependencies used by dataset-only `CatalogReads` builders. */
export type DatasetOnlyAuthorizationDependencies = Readonly<{
  waitForPlatform: () => Promise<Platform>;
  getDatasetById?: (
    options: Readonly<{ id: Dataset.Id; queryClient: QueryClient }>,
  ) => Promise<Dataset.T | undefined>;
  assertMembershipFn?: AuthorizeDatasetReadOptions["assertMembershipFn"];
  assertRelationsFn?: AuthorizeDatasetReadOptions["assertRelationsFn"];
}>;

/** Evaluates `queryClient`'s configured default `staleTime` as a number. */
export function getEffectiveDefaultStaleTime(
  options: Readonly<{ queryClient: QueryClient; query: Query }>,
): number {
  const configured = options.queryClient.getDefaultOptions().queries?.staleTime;
  const resolved =
    typeof configured === "function" ? configured(options.query) : configured;
  if (resolved === "static") {
    return Number.POSITIVE_INFINITY;
  }
  return typeof resolved === "number" ? resolved : 0;
}

/**
 * Reports whether `proof` is still fresh under `queryClient`'s effective
 * `staleTime`, measured strictly from its original transport `fetchedAt`.
 */
export function isSnapshotProofFreshByTime(
  options: Readonly<{
    queryClient: QueryClient;
    query: Query;
    proof: LocationSnapshotProof;
  }>,
): boolean {
  const defaultStaleTime = getEffectiveDefaultStaleTime({
    queryClient: options.queryClient,
    query: options.query,
  });
  if (defaultStaleTime === Number.POSITIVE_INFINITY) {
    return true;
  }
  if (defaultStaleTime <= 0) {
    return false;
  }
  return Date.now() - options.proof.fetchedAt < defaultStaleTime;
}

type AuthBoundaryOptions = {
  datasetId: Dataset.Id;
  generationBefore: number;
  signOutSequenceBefore: number;
  datasetEpochBefore: number;
  workspaceAuthRevocationEpochBefore: number;
};

function _assertAuthBoundaryUnchanged(
  options: Readonly<AuthBoundaryOptions>,
): void {
  if (
    LocationReadScope.isSignedOut() ||
    LocationReadScope.getSignOutSequence() !== options.signOutSequenceBefore
  ) {
    throw new LocationReadScopeError("not-authenticated");
  }
  if (LocationReadScope.getSessionGeneration() !== options.generationBefore) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceAuthRevocationEpoch() !==
    options.workspaceAuthRevocationEpochBefore
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (
    LocationReadScope.getDatasetEpoch(options.datasetId) !==
    options.datasetEpochBefore
  ) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

async function _readAuthenticatedDataset(
  options: Readonly<{
    datasetId: Dataset.Id;
    queryClient: QueryClient;
    dependencies: DatasetOnlyAuthorizationDependencies;
  }>,
): Promise<Dataset.T | undefined> {
  if (options.dependencies.getDatasetById !== undefined) {
    return await options.dependencies.getDatasetById({
      id: options.datasetId,
      queryClient: options.queryClient,
    });
  }
  return await readNullableDatasetById({
    datasetId: options.datasetId,
    queryClient: options.queryClient,
  });
}

function _requireVerifiedWorkspaceId(
  options: Readonly<{
    dataset: Dataset.T | undefined;
    datasetId: Dataset.Id;
  }>,
): Workspace.Id {
  const { dataset, datasetId } = options;
  const workspaceId =
    typeof dataset?.workspaceId === "string" &&
    dataset.workspaceId.trim().length > 0
      ? (dataset.workspaceId.trim() as Workspace.Id)
      : undefined;
  if (
    dataset === undefined ||
    dataset.id !== datasetId ||
    workspaceId === undefined
  ) {
    revokeDatasetScope({ datasetId, reason: "relation-denied" });
    throw new WorkspaceRelationsDeniedError({
      workspaceId: (workspaceId ?? "") as Workspace.Id,
      deniedDatasetIds: [datasetId],
    });
  }
  return workspaceId;
}

async function _runDatasetOnlyAuthorization(
  options: Readonly<{
    datasetId: Dataset.Id;
    queryClient: QueryClient;
    dependencies: DatasetOnlyAuthorizationDependencies;
  }>,
): Promise<LocationReadScopeTicket> {
  const { datasetId, queryClient, dependencies } = options;
  const boundary = {
    datasetId,
    generationBefore: LocationReadScope.getSessionGeneration(),
    signOutSequenceBefore: LocationReadScope.getSignOutSequence(),
    datasetEpochBefore: LocationReadScope.getDatasetEpoch(datasetId),
    workspaceAuthRevocationEpochBefore:
      LocationReadScope.getWorkspaceAuthRevocationEpoch(),
  };
  _assertAuthBoundaryUnchanged(boundary);
  const platform = await dependencies.waitForPlatform();
  LocationReadScope.recordPlatform(platform);
  _assertAuthBoundaryUnchanged(boundary);
  const dataset = await _readAuthenticatedDataset({
    datasetId,
    queryClient,
    dependencies,
  });
  _assertAuthBoundaryUnchanged(boundary);
  const workspaceId = _requireVerifiedWorkspaceId({ dataset, datasetId });
  const ticket = await LocationReadScope.authorizeDatasetRead({
    workspaceId,
    datasetId,
    waitForPlatformFn: async () => {
      return platform;
    },
    assertMembershipFn: dependencies.assertMembershipFn,
    assertRelationsFn: dependencies.assertRelationsFn,
    queryClient,
  });
  LocationReadScope.assertCurrent(ticket);
  return ticket;
}

/**
 * Resolves a dataset's workspace through the authenticated `DatasetClient`
 * read, verifies the returned dataset ID, and completes full membership and
 * per-dataset relation authorization through `LocationReadScope`.
 */
export async function authorizeDatasetOnlyLocationRead(
  options: Readonly<{
    datasetId: Dataset.Id;
    queryClient: QueryClient;
    liveQuery?: Query;
    dependencies: DatasetOnlyAuthorizationDependencies;
  }>,
): Promise<LocationReadScopeTicket> {
  return await runWithAuthorizingLocationQuery({
    query: options.liveQuery,
    run: () => {
      return _runDatasetOnlyAuthorization({
        datasetId: options.datasetId,
        queryClient: options.queryClient,
        dependencies: options.dependencies,
      });
    },
  });
}
