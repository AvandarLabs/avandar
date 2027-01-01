import { getIsOnline } from "@avandar/browser-utils";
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
import { isRebuildingVirtualDatasets } from "@/clients/qetl/QueryMediator/isRebuildingVirtualDatasets/isRebuildingVirtualDatasets";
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
          includeStatementDiagnostics?: boolean;
          neededColumnsByDatasetId?: NeededColumnsByDatasetId;
          conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
          rebuildVirtualDatasets?: boolean;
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
          rebuildVirtualDatasets?: boolean;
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

async function _getWorkspaceDatasets(
  workspaceId: Workspace.Id,
): Promise<Dataset.T[]> {
  const cached = DatasetClient.withCache(AvaQueryClient);
  const reader =
    getIsOnline() === false
      ? cached.withEnsureQueryData()
      : cached.withFetchQuery();
  return reader.getAll(where("workspace_id", "eq", workspaceId));
}

/**
 * Concept IDs the workspace authorizes for query planning and guarded leases.
 * `_createWorkspaceQetlClient` uses them to authorize direct concept reads and
 * coordinate spines needed by nested virtual queries.
 */
async function _getAllWorkspaceConceptIds(
  workspaceId: Workspace.Id,
): Promise<Concept.Id[]> {
  const cached = ConceptClient.withCache(AvaQueryClient);
  const reader =
    getIsOnline() === false
      ? cached.withEnsureQueryData()
      : cached.withFetchQuery();
  return (await reader.getAll(where("workspace_id", "eq", workspaceId))).map(
    prop("id"),
  );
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

type WorkspaceCatalogReaders = {
  getDatasets: () => Promise<Dataset.T[]>;
  getConceptIds: () => Promise<Concept.Id[]>;
};

function _createRebuildingCatalogReaders(
  workspaceId: Workspace.Id,
): WorkspaceCatalogReaders {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  let datasetsPromise: Promise<Dataset.T[]> | undefined;
  let conceptIdsPromise: Promise<Concept.Id[]> | undefined;
  return {
    getDatasets: () => {
      datasetsPromise ??= DatasetClient.getAll(inWorkspace).then((datasets) => {
        if (DatasetClient.QueryKeys?.getAll) {
          AvaQueryClient.setQueryData(
            DatasetClient.QueryKeys.getAll(inWorkspace),
            datasets,
          );
        }
        return datasets;
      });
      return datasetsPromise;
    },
    getConceptIds: () => {
      conceptIdsPromise ??= ConceptClient.getAll(inWorkspace).then(
        (concepts) => {
          if (ConceptClient.QueryKeys?.getAll) {
            AvaQueryClient.setQueryData(
              ConceptClient.QueryKeys.getAll(inWorkspace),
              concepts,
            );
          }
          return concepts.map(prop("id"));
        },
      );
      return conceptIdsPromise;
    },
  };
}

function _getWorkspaceCatalogReaders(
  options: Readonly<
    WorkspaceQetlClientOptions & { catalogReaders?: WorkspaceCatalogReaders }
  >,
) {
  const getDatasets =
    options.catalogReaders?.getDatasets ??
    (() => {
      return _getWorkspaceDatasets(options.workspaceId);
    });
  const getConceptIds =
    options.catalogReaders?.getConceptIds ??
    (() => {
      return _getAllWorkspaceConceptIds(options.workspaceId);
    });
  const getAllDatasetIds = async (): Promise<Dataset.Id[]> => {
    return (await getDatasets()).map(prop("id"));
  };
  return { getDatasets, getConceptIds, getAllDatasetIds };
}

function _createGetWorkspaceLeaseConceptIds({
  getDatasets,
  getConceptIds,
}: Readonly<WorkspaceCatalogReaders>) {
  return async (queryDependencies: readonly Dataset.Id[]) => {
    const datasets = await getDatasets();
    const hasVirtualDependency = datasets.some((dataset) => {
      return (
        dataset.sourceType === "virtual" &&
        queryDependencies.includes(dataset.id)
      );
    });
    return hasVirtualDependency ? await getConceptIds() : [];
  };
}

function _createGetWorkspaceQueryDependencies({
  workspaceId,
  getWorkspaceDatasetIds,
}: Readonly<{
  workspaceId: Workspace.Id;
  getWorkspaceDatasetIds: (() => Promise<Dataset.Id[]>) | undefined;
}>): (rawSql: string) => ReturnType<typeof assertWorkspaceRelations> {
  // Membership is checked per run. This checks each relation the SQL names.
  return async (rawSql) => {
    return await assertWorkspaceRelations({
      workspaceId,
      referencedDatasetIds: DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(rawSql),
      ...(getWorkspaceDatasetIds ? { getWorkspaceDatasetIds } : {}),
    });
  };
}

function _createWorkspaceQetlClient(
  options: Readonly<
    WorkspaceQetlClientOptions & { catalogReaders?: WorkspaceCatalogReaders }
  >,
): IQueryMediator {
  const { getDatasets, getConceptIds, getAllDatasetIds } =
    _getWorkspaceCatalogReaders(options);
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: _createGetWorkspaceQueryDependencies({
        workspaceId: options.workspaceId,
        getWorkspaceDatasetIds: options.catalogReaders
          ? getAllDatasetIds
          : undefined,
      }),
      planConceptRelations: async ({ rawSql, conceptSpineRestrictions }) => {
        return await getConceptRelationPlansFromSql({
          rawSql,
          conceptSpineRestrictions,
          allowlist: {
            getAllowedConceptIds: getConceptIds,
            getAllowedDatasetIds: getAllDatasetIds,
          },
        });
      },
      getDuckDbLeaseDatasetIds: getAllDatasetIds,
      getDuckDbLeaseConceptIds: _createGetWorkspaceLeaseConceptIds({
        getDatasets,
        getConceptIds,
      }),
      // The workspace tier, scoped to this workspace and this user. A public
      // session holds `LocalPublicDatasetRelationCache` instead, so neither can
      // reach the other's entries by construction rather than by a predicate.
      relationCache: DexieRelationCache,
      workspaceDictionaryScope: {
        workspaceId: options.workspaceId,
        userId: options.userId,
      },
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
  includeStatementDiagnostics?: boolean;
  neededColumnsByDatasetId?: NeededColumnsByDatasetId;
  conceptSpineRestrictions?: readonly ConceptSpineRestriction[];
  rebuildVirtualDatasets?: boolean;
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
        workspaceId,
        returnType = "js",
        assertQueryRelations,
        derivedDatasetId,
        ...query
      }: Readonly<RunQueryOptions>): Promise<
        QueryResult.T<RowObject> | Blob
      > => {
        // The assertion owns the session read and hands back the principal it
        // verified, so a query costs one session read rather than two. That
        // read is a keychain IPC round trip on desktop, and column summaries
        // issue several queries per column.
        const userId = await assertWorkspaceMembership({ workspaceId });

        const queryOptions = {
          ...query,
          ...(assertQueryRelations
            ? { assertQueryRelations, derivedDatasetId }
            : {}),
        };
        const client = isRebuildingVirtualDatasets(queryOptions)
          ? _createWorkspaceQetlClient({
              workspaceId,
              userId,
              catalogReaders: _createRebuildingCatalogReaders(workspaceId),
            })
          : await getClient({ workspaceId, userId });
        return returnType === "parquet"
          ? await client.runQuery({ ...queryOptions, returnType })
          : await client.runQuery<RowObject>({ ...queryOptions, returnType });
      },
    };
  },
}) as IWorkspaceQetlClient;
