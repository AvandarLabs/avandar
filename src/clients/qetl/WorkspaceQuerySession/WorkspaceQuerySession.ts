import { createModule } from "@avandar/modules";
import { prop, where } from "@avandar/utils";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { assertWorkspaceMembership } from "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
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
  QueryRelationAssertion,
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
          assertQueryRelations?: QueryRelationAssertion;
          derivedDatasetId?: Dataset.Id;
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
          onRelationFetched?: RelationFetchedListener;
        }>,
      ): Promise<Blob>;
    };
  }
>;

type WorkspaceQetlClientOptions = {
  userId: UserId;
  workspaceId: Workspace.Id;
};

async function _getAllWorkspaceDatasetIds(
  workspaceId: Workspace.Id,
): Promise<Dataset.Id[]> {
  return (
    await DatasetClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(where("workspace_id", "eq", workspaceId))
  ).map(prop("id"));
}

/**
 * Concept IDs the workspace authorizes for query planning and guarded leases.
 * `_createWorkspaceQetlClient` uses them to authorize direct concept reads and
 * coordinate spines needed by nested virtual queries.
 */
async function _getAllWorkspaceConceptIds(
  workspaceId: Workspace.Id,
): Promise<Concept.Id[]> {
  return (
    await ConceptClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(where("workspace_id", "eq", workspaceId))
  ).map(prop("id"));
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

async function _getWorkspaceDuckDbLeaseConceptIds({
  workspaceId,
  queryDependencies,
}: Readonly<{
  workspaceId: Workspace.Id;
  queryDependencies: readonly Dataset.Id[];
}>): Promise<Concept.Id[]> {
  const datasets = await DatasetClient.withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("workspace_id", "eq", workspaceId));
  return datasets.some((dataset) => {
    return (
      dataset.sourceType === "virtual" && queryDependencies.includes(dataset.id)
    );
  })
    ? await _getAllWorkspaceConceptIds(workspaceId)
    : [];
}

function _createWorkspaceQetlClient(
  options: Readonly<WorkspaceQetlClientOptions>,
): IQueryMediator {
  const getAllDatasetIds = async (): Promise<Dataset.Id[]> => {
    return await _getAllWorkspaceDatasetIds(options.workspaceId);
  };
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      // The per-relation half of authorization. Membership is checked once per
      // `runQuery` above; this checks what the statement actually named, and
      // refuses rather than silently dropping a reference the workspace does
      // not own.
      getQueryDependencies: async (rawSql) => {
        return await assertWorkspaceRelations({
          workspaceId: options.workspaceId,
          referencedDatasetIds:
            DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(rawSql),
        });
      },
      planConceptRelations: async ({ rawSql, conceptSpineRestrictions }) => {
        return await getConceptRelationPlansFromSql({
          rawSql,
          conceptSpineRestrictions,
          allowlist: {
            getAllowedConceptIds: async () => {
              return await _getAllWorkspaceConceptIds(options.workspaceId);
            },
            getAllowedDatasetIds: getAllDatasetIds,
          },
        });
      },
      getDuckDbLeaseDatasetIds: getAllDatasetIds,
      getDuckDbLeaseConceptIds: async (queryDependencies) => {
        return await _getWorkspaceDuckDbLeaseConceptIds({
          workspaceId: options.workspaceId,
          queryDependencies,
        });
      },
      // The workspace tier, scoped to this workspace and this user. A public
      // session holds `LocalPublicDatasetRelationCache` instead, so neither can
      // reach the other's entries by construction rather than by a predicate.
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
  const clientCache: Record<`${Workspace.Id}_${UserId}`, IQueryMediator> = {};
  return async (
    options: Readonly<WorkspaceQetlClientOptions>,
  ): Promise<IQueryMediator> => {
    const cacheKey = `${options.workspaceId}_${options.userId}` as const;
    const cachedClient = clientCache[cacheKey];
    if (cachedClient) {
      return cachedClient;
    }
    const client = _createWorkspaceQetlClient(options);
    clientCache[cacheKey] = client;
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
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
  onRelationFetched?: RelationFetchedListener;
};

/** Runs QETL queries against datasets belonging to the active workspace. */
export const WorkspaceQuerySession = createModule("WorkspaceQuerySession", {
  builder: () => {
    const getClient = _createGetWorkspaceQetlClient();

    return {
      runQuery: async <RowObject extends UnknownRow = UnknownRow>({
        rawSql,
        workspaceId,
        returnType = "js",
        signal,
        neededColumnsByDatasetId,
        conceptSpineRestrictions,
        assertQueryRelations,
        derivedDatasetId,
        onRelationFetched,
      }: Readonly<RunQueryOptions>): Promise<
        QueryResult.T<RowObject> | Blob
      > => {
        // The assertion owns the session read and hands back the principal it
        // verified, so a query costs one session read rather than two. That
        // read is a keychain IPC round trip on desktop, and column summaries
        // issue several queries per column.
        const userId = await assertWorkspaceMembership({ workspaceId });

        const client = await getClient({ workspaceId, userId });

        if (returnType === "parquet") {
          return await client.runQuery({
            rawSql,
            returnType: "parquet",
            signal,
            neededColumnsByDatasetId,
            conceptSpineRestrictions,
            ...(assertQueryRelations
              ? { assertQueryRelations, derivedDatasetId }
              : {}),
            onRelationFetched,
          });
        }

        return await client.runQuery<RowObject>({
          rawSql,
          returnType: "js",
          signal,
          neededColumnsByDatasetId,
          conceptSpineRestrictions,
          ...(assertQueryRelations
            ? { assertQueryRelations, derivedDatasetId }
            : {}),
          onRelationFetched,
        });
      },
    };
  },
}) as IWorkspaceQetlClient;
