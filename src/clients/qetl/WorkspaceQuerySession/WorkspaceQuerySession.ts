import { createModule } from "@avandar/modules";
import { prop, where } from "@avandar/utils";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { getConceptRelationPlansFromSql } from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  ConceptRelationPlan,
  ConceptSpineRestriction,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type {
  NeededColumnsByDatasetId,
  RelationFetchedListener,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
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
          onRelationFetched?: RelationFetchedListener;
        }>,
      ): Promise<Blob>;
    };
  }
>;

type WorkspaceQetlClientOptions = {
  userId: UserId;
  workspaceId: Workspace.Id;
  sessionGeneration: number;
  workspaceEpoch: number;
};

type CachedWorkspaceQetlClient = Readonly<{
  client: IQueryMediator;
  sessionGeneration: number;
  workspaceEpoch: number;
  workspaceId: Workspace.Id;
}>;

async function _getAllWorkspaceDatasetIds(
  workspaceId: Workspace.Id,
): Promise<Dataset.Id[]> {
  return (
    await DatasetClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(where("workspace_id", "eq", workspaceId))
  ).map(prop("id"));
}

function _assertAllowlistReadCurrent(
  options: Readonly<{
    clientOptions: Readonly<WorkspaceQetlClientOptions>;
    workspaceAuthRevocationEpochBefore: number;
  }>,
): void {
  const { clientOptions, workspaceAuthRevocationEpochBefore } = options;
  if (
    LocationReadScope.isSignedOut() ||
    LocationReadScope.getSessionGeneration() !== clientOptions.sessionGeneration
  ) {
    throw new LocationReadScopeError("session-generation-mismatch");
  }
  if (
    LocationReadScope.getWorkspaceEpoch(clientOptions.workspaceId) !==
      clientOptions.workspaceEpoch ||
    LocationReadScope.getWorkspaceAuthRevocationEpoch() !==
      workspaceAuthRevocationEpochBefore
  ) {
    throw new LocationReadScopeError("workspace-epoch-mismatch");
  }
}

async function _getFreshWorkspaceDatasetIds(
  clientOptions: Readonly<WorkspaceQetlClientOptions>,
): Promise<Dataset.Id[]> {
  const workspaceAuthRevocationEpochBefore =
    LocationReadScope.getWorkspaceAuthRevocationEpoch();
  const datasetIds = (
    await DatasetClient.withCache(AvaQueryClient)
      .withFetchQuery()
      .getAll(where("workspace_id", "eq", clientOptions.workspaceId))
  ).map(prop("id"));
  _assertAllowlistReadCurrent({
    clientOptions,
    workspaceAuthRevocationEpochBefore,
  });
  return datasetIds;
}

/**
 * Every concept id the workspace owns.
 *
 * This is the other half of the relation allowlist, and the highest-risk line
 * in this file: a concept relation is named
 * `concept_<uuid>` in SQL, and without an intersection against this list a
 * `concept_<uuid>` belonging to another workspace would be planned and loaded
 * from a session that has no business reading it. The dataset half of the gate
 * has always existed; adding concepts to the loading path without adding them
 * here would open exactly the hole the dataset half closes.
 *
 * Read with `withFetchQuery` so invalidation and staleness take effect on
 * owner changes, and never reached by a concept-free query.
 */
async function _getAllWorkspaceConceptIds(
  clientOptions: Readonly<WorkspaceQetlClientOptions>,
): Promise<Concept.Id[]> {
  const workspaceAuthRevocationEpochBefore =
    LocationReadScope.getWorkspaceAuthRevocationEpoch();
  const conceptIds = (
    await ConceptClient.withCache(AvaQueryClient)
      .withFetchQuery()
      .getAll(where("workspace_id", "eq", clientOptions.workspaceId))
  ).map(prop("id"));
  _assertAllowlistReadCurrent({
    clientOptions,
    workspaceAuthRevocationEpochBefore,
  });
  return conceptIds;
}

async function _prepareWorkspaceDatasets(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    datasetDuckDbLease: Parameters<
      typeof DuckDbClient.dropTableViewAndFile
    >[0]["datasetDuckDbLease"];
  }>,
): Promise<void> {
  const publicOwnedDatasetIds = options.datasetIds.filter(
    DatasetDuckDbCoordinator.hasPublicSnapshotDatasetOwner,
  );
  await Promise.all(
    publicOwnedDatasetIds.map(async (datasetId) => {
      await DuckDbClient.dropTableViewAndFile({
        tableOrViewName: datasetId,
        datasetDuckDbLease: options.datasetDuckDbLease,
      });
    }),
  );
}

async function _planWorkspaceConceptRelations(
  options: Readonly<{
    clientOptions: WorkspaceQetlClientOptions;
    rawSql: string;
    conceptSpineRestrictions: readonly ConceptSpineRestriction[];
  }>,
): Promise<ConceptRelationPlan[]> {
  const { clientOptions, rawSql, conceptSpineRestrictions } = options;
  try {
    return await getConceptRelationPlansFromSql({
      rawSql,
      conceptSpineRestrictions,
      allowlist: {
        getAllowedConceptIds: async () => {
          return await _getAllWorkspaceConceptIds(clientOptions);
        },
        getAllowedDatasetIds: async () => {
          return await _getFreshWorkspaceDatasetIds(clientOptions);
        },
      },
    });
  } catch (error) {
    if (error instanceof ConceptRelationDeniedError) {
      if (error.deniedDatasetIds.length > 0) {
        error.deniedDatasetIds.forEach((datasetId) => {
          LocationReadScope.revoke(datasetId);
        });
      } else {
        LocationReadScope.revokeWorkspace(clientOptions.workspaceId);
      }
    }
    throw error;
  }
}

function _createWorkspaceQetlClient(
  options: Readonly<WorkspaceQetlClientOptions>,
): IQueryMediator {
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      // Explicit verified workspace/user pair bound to the active generation.
      workspaceAuthorization: Object.freeze({
        userId: options.userId,
        workspaceId: options.workspaceId,
        sessionGeneration: options.sessionGeneration,
        workspaceEpoch: options.workspaceEpoch,
      }),
      getQueryDependencies: async (rawSql) => {
        return await assertWorkspaceRelations({
          workspaceId: options.workspaceId,
          referencedDatasetIds:
            DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(rawSql),
        });
      },
      assertQueryDependencies: async (datasetIds) => {
        return await assertWorkspaceRelations({
          workspaceId: options.workspaceId,
          referencedDatasetIds: datasetIds,
        });
      },
      planConceptRelations: async ({ rawSql, conceptSpineRestrictions }) => {
        return await _planWorkspaceConceptRelations({
          clientOptions: options,
          rawSql,
          conceptSpineRestrictions,
        });
      },
      getDuckDbLeaseDatasetIds: async () => {
        return await _getAllWorkspaceDatasetIds(options.workspaceId);
      },
      relationCache: DexieRelationCache,
      principalKey: makePrincipalKeyFromWorkspaceSession({
        workspaceId: options.workspaceId,
        userId: options.userId,
      }),
      prepareDuckDbDatasets: _prepareWorkspaceDatasets,
    },
  });
}

function _createGetWorkspaceQetlClient(): (
  options: Readonly<WorkspaceQetlClientOptions>,
) => Promise<IQueryMediator> {
  const clientCache = new Map<string, CachedWorkspaceQetlClient>();
  LocationReadScope.subscribe((event) => {
    if (event.scope === "session") {
      clientCache.clear();
      return;
    }
    if (event.scope === "workspace") {
      Array.from(clientCache.entries()).forEach(([key, entry]) => {
        if (entry.workspaceId === event.workspaceId) {
          clientCache.delete(key);
        }
      });
    }
  });
  return async (
    options: Readonly<WorkspaceQetlClientOptions>,
  ): Promise<IQueryMediator> => {
    const cacheKey = `${options.workspaceId}_${options.userId}`;
    const cachedEntry = clientCache.get(cacheKey);
    if (
      cachedEntry !== undefined &&
      cachedEntry.sessionGeneration === options.sessionGeneration &&
      cachedEntry.workspaceEpoch === options.workspaceEpoch &&
      cachedEntry.sessionGeneration ===
        LocationReadScope.getSessionGeneration() &&
      cachedEntry.workspaceEpoch ===
        LocationReadScope.getWorkspaceEpoch(options.workspaceId)
    ) {
      return cachedEntry.client;
    }
    clientCache.delete(cacheKey);
    const client = _createWorkspaceQetlClient(options);
    clientCache.set(cacheKey, {
      client,
      sessionGeneration: options.sessionGeneration,
      workspaceEpoch: options.workspaceEpoch,
      workspaceId: options.workspaceId,
    });
    return client;
  };
}

type RunQueryOptions = {
  rawSql: string;
  workspaceId: Workspace.Id;
  returnType?: "js" | "parquet";
  signal?: AbortSignal;
  neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
  onRelationFetched?: RelationFetchedListener;
};

async function _authorizeWorkspaceSessionEntry(
  workspaceId: Workspace.Id,
): Promise<WorkspaceQetlClientOptions> {
  const generationBefore = LocationReadScope.getSessionGeneration();
  const signOutSequenceBefore = LocationReadScope.getSignOutSequence();
  const workspaceEpochBefore = LocationReadScope.getWorkspaceEpoch(workspaceId);
  // The assertion owns the session read and hands back the principal it
  // verified, so a query costs one session read rather than two.
  const userId = await assertWorkspaceMembership({ workspaceId });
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

async function _runAuthorizedWorkspaceQuery<
  RowObject extends UnknownRow = UnknownRow,
>(
  options: Readonly<{
    getClient: (
      clientOptions: Readonly<WorkspaceQetlClientOptions>,
    ) => Promise<IQueryMediator>;
    params: Readonly<RunQueryOptions>;
  }>,
): Promise<QueryResult.T<RowObject> | Blob> {
  const { workspaceId, returnType = "js", ...queryParams } = options.params;
  const auth = await _authorizeWorkspaceSessionEntry(workspaceId);
  const client = await options.getClient(auth);
  return returnType === "parquet"
    ? await client.runQuery({ ...queryParams, returnType: "parquet" })
    : await client.runQuery<RowObject>({ ...queryParams, returnType: "js" });
}

/** Runs QETL queries against datasets belonging to the active workspace. */
export const WorkspaceQuerySession = createModule("WorkspaceQuerySession", {
  builder: () => {
    const getClient = _createGetWorkspaceQetlClient();
    return {
      runQuery: async <RowObject extends UnknownRow = UnknownRow>(
        params: Readonly<RunQueryOptions>,
      ): Promise<QueryResult.T<RowObject> | Blob> => {
        return await _runAuthorizedWorkspaceQuery<RowObject>({
          getClient,
          params,
        });
      },
    };
  },
}) as IWorkspaceQetlClient;
