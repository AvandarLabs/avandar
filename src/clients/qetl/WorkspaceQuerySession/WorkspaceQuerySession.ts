import { createModule } from "@avandar/modules";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createWorkspaceQetlClientCache } from "@/clients/qetl/WorkspaceQuerySession/createWorkspaceQetlClientCache";
import { getRefusableDatasetIdsFromSql } from "@/clients/qetl/WorkspaceQuerySession/getRefusableDatasetIdsFromSql";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { Platform } from "$/platform/types/Platform.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  QueryRelationAssertion,
  ConceptSpineRestriction,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type {
  CollectAddressChainsOptions,
  CollectAddressChainsResult,
  LocationSourcesReadListener,
  NeededColumnsByDatasetId,
  RelationFetchedListener,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { WorkspaceQetlClientOptions } from "@/clients/qetl/WorkspaceQuerySession/createWorkspaceQetlClientCache";
import type { Module } from "@avandar/modules";
import type { EmptyObject } from "@avandar/utils";

/** Public type for i workspace qetl client. */
export type IWorkspaceQetlClient = Module<
  "WorkspaceQuerySession",
  EmptyObject,
  {
    runQuery: {
      <RowObject extends UnknownRow = UnknownRow>(
        params: Readonly<{
          rawSql: string;
          workspaceId: Workspace.Id;
          returnType?: "js";
          signal?: AbortSignal;
          neededColumnsByDatasetId?: NeededColumnsByDatasetId;
          conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
          assertQueryRelations?: QueryRelationAssertion;
          derivedDatasetId?: Dataset.Id;
          requireCompleteLocationSources?: boolean;
          onLocationSourcesRead?: LocationSourcesReadListener;
          onRelationFetched?: RelationFetchedListener;
        }>,
      ): Promise<QueryResult.T<RowObject>>;
      (
        params: Readonly<{
          rawSql: string;
          workspaceId: Workspace.Id;
          returnType: "parquet";
          signal?: AbortSignal;
          neededColumnsByDatasetId?: NeededColumnsByDatasetId;
          conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
          assertQueryRelations?: QueryRelationAssertion;
          derivedDatasetId?: Dataset.Id;
          requireCompleteLocationSources?: boolean;
          onLocationSourcesRead?: LocationSourcesReadListener;
          onRelationFetched?: RelationFetchedListener;
        }>,
      ): Promise<Blob>;
    };
    /**
     * Authorizes workspace membership and per-dataset access, then collects
     * lookup chains and full address totals for the dataset.
     */
    collectAddressChains: (
      params: Readonly<
        CollectAddressChainsOptions & { workspaceId: Workspace.Id }
      >,
    ) => Promise<CollectAddressChainsResult>;
  }
>;

type RunQueryOptions = {
  rawSql: string;
  workspaceId: Workspace.Id;
  returnType?: "js" | "parquet";
  signal?: AbortSignal;
  neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
  requireCompleteLocationSources?: boolean;
  onLocationSourcesRead?: LocationSourcesReadListener;
  onRelationFetched?: RelationFetchedListener;
};

type WorkspaceCollectAddressChainsParams = CollectAddressChainsOptions & {
  workspaceId: Workspace.Id;
};

type PostRelationScopeCheckOptions = Readonly<{
  auth: WorkspaceQetlClientOptions;
  datasetId: Dataset.Id;
  datasetEpochBefore: number;
  platform: Platform;
  workspaceAuthRevocationEpochBefore: number;
}>;

type ClientCacheGetter = (
  clientOptions: Readonly<WorkspaceQetlClientOptions>,
) => Promise<IQueryMediator>;

function _assertPlatformBoundaryUnchanged(
  options: Readonly<{
    workspaceId: Workspace.Id;
    generationBefore: number;
    signOutSequenceBefore: number;
    workspaceEpochBefore: number;
  }>,
): void {
  if (
    LocationReadScope.getSignOutSequence() !== options.signOutSequenceBefore
  ) {
    throw new WorkspaceMembershipDeniedError({
      code: "not-authenticated",
      workspaceId: options.workspaceId,
    });
  }
  if (LocationReadScope.getSessionGeneration() !== options.generationBefore) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceEpoch(options.workspaceId) !==
    options.workspaceEpochBefore
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
}

type AuthorizeWorkspaceSessionEntryOptions = {
  workspaceId: Workspace.Id;
  datasetIds: readonly Dataset.Id[];
  generationBefore: number;
  signOutSequenceBefore: number;
  workspaceEpochBefore: number;
};

async function _authorizeWorkspaceSessionEntry(
  options: Readonly<AuthorizeWorkspaceSessionEntryOptions>,
): Promise<WorkspaceQetlClientOptions> {
  const {
    workspaceId,
    datasetIds,
    generationBefore,
    signOutSequenceBefore,
    workspaceEpochBefore,
  } = options;
  // The assertion owns the session read and hands back the principal it
  // verified, so a query costs one session read rather than two.
  const userId = await assertWorkspaceMembership({ workspaceId, datasetIds });
  try {
    const { sessionGeneration, workspaceEpoch } =
      LocationReadScope.verifyWorkspaceSessionEntry({
        workspaceId,
        userId,
        generationBefore,
        signOutSequenceBefore,
        workspaceEpochBefore,
      });
    return { workspaceId, userId, sessionGeneration, workspaceEpoch };
  } catch (error) {
    if (
      error instanceof LocationReadScopeError &&
      error.code === "not-authenticated"
    ) {
      throw new WorkspaceMembershipDeniedError({
        code: "not-authenticated",
        workspaceId,
      });
    }
    throw error;
  }
}

function _assertPostRelationScopeCurrent(
  options: PostRelationScopeCheckOptions,
): void {
  const { auth, datasetId, datasetEpochBefore, platform } = options;
  if (LocationReadScope.isSignedOut()) {
    throw new LocationReadScopeError("not-authenticated");
  }
  const currentUserId = LocationReadScope.getAuthenticatedUserId();
  if (currentUserId !== undefined && currentUserId !== auth.userId) {
    throw new LocationReadScopeError("owner-mismatch");
  }
  if (LocationReadScope.getSessionGeneration() !== auth.sessionGeneration) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceEpoch(auth.workspaceId) !==
      auth.workspaceEpoch ||
    LocationReadScope.getWorkspaceAuthRevocationEpoch() !==
      options.workspaceAuthRevocationEpochBefore
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
  if (LocationReadScope.getDatasetEpoch(datasetId) !== datasetEpochBefore) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  if (LocationReadScope.getCurrentPlatform() !== platform) {
    throw new LocationReadScopeError("platform-mismatch");
  }
}

async function _authorizeCollectAddressChainsEntry(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: Dataset.Id }>,
): Promise<WorkspaceQetlClientOptions> {
  const { workspaceId, datasetId } = options;
  const boundaryBefore = {
    workspaceId,
    generationBefore: LocationReadScope.getSessionGeneration(),
    signOutSequenceBefore: LocationReadScope.getSignOutSequence(),
    workspaceEpochBefore: LocationReadScope.getWorkspaceEpoch(workspaceId),
  };
  const platform = await waitForPlatform();
  _assertPlatformBoundaryUnchanged(boundaryBefore);
  LocationReadScope.recordPlatform(platform);

  const auth = await _authorizeWorkspaceSessionEntry({
    ...boundaryBefore,
    datasetIds: [datasetId],
  });
  const datasetEpochBefore = LocationReadScope.getDatasetEpoch(datasetId);
  const workspaceAuthRevocationEpochBefore =
    LocationReadScope.getWorkspaceAuthRevocationEpoch();
  const authorizedDatasetIds = await assertWorkspaceRelations({
    workspaceId,
    referencedDatasetIds: [datasetId],
  });
  if (!authorizedDatasetIds.includes(datasetId)) {
    LocationReadScope.revoke(datasetId);
    throw new WorkspaceRelationsDeniedError({
      workspaceId,
      deniedDatasetIds: [datasetId],
    });
  }
  _assertPostRelationScopeCurrent({
    auth,
    datasetId,
    datasetEpochBefore,
    platform,
    workspaceAuthRevocationEpochBefore,
  });
  return auth;
}

async function _runAuthorizedWorkspaceQuery<
  RowObject extends UnknownRow = UnknownRow,
>(
  options: Readonly<{
    getClient: ClientCacheGetter;
    params: Readonly<RunQueryOptions>;
  }>,
): Promise<QueryResult.T<RowObject> | Blob> {
  const { workspaceId, returnType = "js", ...queryParams } = options.params;
  const auth = await _authorizeWorkspaceSessionEntry({
    workspaceId,
    datasetIds: getRefusableDatasetIdsFromSql({
      rawSql: queryParams.rawSql,
      workspaceId,
    }),
    generationBefore: LocationReadScope.getSessionGeneration(),
    signOutSequenceBefore: LocationReadScope.getSignOutSequence(),
    workspaceEpochBefore: LocationReadScope.getWorkspaceEpoch(workspaceId),
  });
  const client = await options.getClient(auth);
  return returnType === "parquet"
    ? await client.runQuery({ ...queryParams, returnType: "parquet" })
    : await client.runQuery<RowObject>({ ...queryParams, returnType: "js" });
}

async function _collectAuthorizedWorkspaceAddressChains(
  options: Readonly<{
    getClient: ClientCacheGetter;
    params: Readonly<WorkspaceCollectAddressChainsParams>;
  }>,
): Promise<CollectAddressChainsResult> {
  const { workspaceId, ...collectOptions } = options.params;
  const auth = await _authorizeCollectAddressChainsEntry({
    workspaceId,
    datasetId: collectOptions.datasetId,
  });
  const client = await options.getClient(auth);
  return await client.collectAddressChains(collectOptions);
}

/** Runs QETL queries against datasets belonging to the active workspace. */
export const WorkspaceQuerySession = createModule("WorkspaceQuerySession", {
  builder: () => {
    const getClient = createWorkspaceQetlClientCache();
    return {
      runQuery: async <RowObject extends UnknownRow = UnknownRow>(
        params: Readonly<RunQueryOptions>,
      ): Promise<QueryResult.T<RowObject> | Blob> => {
        return await _runAuthorizedWorkspaceQuery<RowObject>({
          getClient,
          params,
        });
      },
      collectAddressChains: async (
        params: Readonly<WorkspaceCollectAddressChainsParams>,
      ): Promise<CollectAddressChainsResult> => {
        return await _collectAuthorizedWorkspaceAddressChains({
          getClient,
          params,
        });
      },
    };
  },
}) as IWorkspaceQetlClient;
