/**
 * Dataset-only authorization helpers for `CatalogReads` query builders:
 * resolves workspace via authenticated `DatasetClient.getById`, verifies
 * returned dataset ID, membership, and per-dataset relation access, and
 * checks whether cached authorization lists are still fresh.
 */

import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { runWithAuthorizingLocationQuery } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationQueryCacheCleanup";
import { revokeDatasetScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type {
  AuthorizeDatasetReadOptions,
  LocationReadScopeTicket,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";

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

function _isQueryFreshInCache(
  options: Readonly<{ queryClient: QueryClient; queryKey: QueryKey }>,
): boolean {
  const query = options.queryClient.getQueryCache().find({
    queryKey: options.queryKey,
  });
  if (
    query === undefined ||
    query.state.status !== "success" ||
    query.state.isInvalidated
  ) {
    return false;
  }
  const defaultStaleTime = getEffectiveDefaultStaleTime({
    queryClient: options.queryClient,
    query,
  });
  return !query.isStaleByTime(defaultStaleTime);
}

/**
 * Checks whether all three authorization queries backing a dataset-only
 * location proof are present, non-invalidated, and fresh in `queryClient`.
 * Returns `false` when custom auth overrides are installed so the builder
 * always runs its injected authorization checks before reusing cache.
 */
export function hasFreshDatasetOnlyAuthorization(
  options: Readonly<{
    queryClient: QueryClient;
    proof: LocationSnapshotProof;
    dependencies: DatasetOnlyAuthorizationDependencies;
  }>,
): boolean {
  const { queryClient, proof, dependencies } = options;
  if (
    dependencies.getDatasetById !== undefined ||
    dependencies.assertMembershipFn !== undefined ||
    dependencies.assertRelationsFn !== undefined
  ) {
    return false;
  }
  const datasetByIdKey = DatasetClient.QueryKeys?.getById?.({
    id: proof.datasetId,
  });
  const workspacesKey =
    WorkspaceClient.QueryKeys?.getWorkspacesOfCurrentUser?.();
  const workspaceDatasetsKey = DatasetClient.QueryKeys?.getAll?.(
    where("workspace_id", "eq", proof.workspaceId),
  );
  if (
    datasetByIdKey === undefined ||
    workspacesKey === undefined ||
    workspaceDatasetsKey === undefined
  ) {
    return false;
  }
  return (
    _isQueryFreshInCache({ queryClient, queryKey: datasetByIdKey }) &&
    _isQueryFreshInCache({ queryClient, queryKey: workspacesKey }) &&
    _isQueryFreshInCache({ queryClient, queryKey: workspaceDatasetsKey })
  );
}

function _assertAuthBoundaryUnchanged(
  options: Readonly<{
    datasetId: Dataset.Id;
    generationBefore: number;
    signOutSequenceBefore: number;
    datasetEpochBefore: number;
  }>,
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
  return await DatasetClient.withCache(options.queryClient)
    .withFetchQuery()
    .getById({ id: options.datasetId });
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
  const { datasetId, queryClient, liveQuery, dependencies } = options;
  return await runWithAuthorizingLocationQuery({
    query: liveQuery,
    run: async () => {
      const boundary = {
        datasetId,
        generationBefore: LocationReadScope.getSessionGeneration(),
        signOutSequenceBefore: LocationReadScope.getSignOutSequence(),
        datasetEpochBefore: LocationReadScope.getDatasetEpoch(datasetId),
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
    },
  });
}
