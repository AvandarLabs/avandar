import { getIsOnline } from "@avandar/browser-utils";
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
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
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
  VirtualDatasetSnapshot,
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
          virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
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

function _verifyReaderDatasets({
  datasets,
  snapshot,
  workspaceId,
}: Readonly<{
  datasets: Dataset.T[];
  snapshot: Readonly<VirtualDatasetSnapshot>;
  workspaceId: Workspace.Id;
}>): Dataset.T[] {
  // A layer may use only one source, but the reader grant covers
  // the whole map. Check every source before running any layer.
  const readable = datasets.filter((dataset) => {
    const checked = snapshot.datasetsById.get(dataset.id);
    return (
      dataset.workspaceId === workspaceId &&
      checked?.sourceType === dataset.sourceType
    );
  });
  const readableIds = new Set(readable.map(prop("id")));
  const deniedDatasetIds = [...snapshot.datasetsById.keys()].filter((id) => {
    return !readableIds.has(id);
  });
  if (deniedDatasetIds.length > 0) {
    const denial = new WorkspaceRelationsDeniedError({
      workspaceId,
      deniedDatasetIds,
    });
    // A sibling may already have passed its own catalog check
    // and be waiting for a DuckDB lease.
    snapshot.revocation.abort(denial);
    throw denial;
  }
  return readable;
}

function _createRebuildingCatalogReaders({
  workspaceId,
  snapshot,
}: Readonly<{
  workspaceId: Workspace.Id;
  snapshot?: Readonly<VirtualDatasetSnapshot>;
}>): WorkspaceCatalogReaders {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  let datasetsPromise: Promise<Dataset.T[]> | undefined;
  let conceptIdsPromise: Promise<Concept.Id[]> | undefined;
  return {
    getDatasets: () => {
      datasetsPromise ??= DatasetClient.getAll(inWorkspace).then((datasets) => {
        if (snapshot) {
          return _verifyReaderDatasets({ datasets, snapshot, workspaceId });
        }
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
          if (!snapshot && ConceptClient.QueryKeys?.getAll) {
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

function _createWorkspaceQetlClient(
  options: Readonly<
    WorkspaceQetlClientOptions & { catalogReaders?: WorkspaceCatalogReaders }
  >,
): IQueryMediator {
  const { getDatasets, getConceptIds, getAllDatasetIds } =
    _getWorkspaceCatalogReaders(options);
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
          ...(options.catalogReaders
            ? { getWorkspaceDatasetIds: getAllDatasetIds }
            : {}),
        });
      },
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
  virtualDatasetSnapshot?: Readonly<VirtualDatasetSnapshot>;
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
  onRelationFetched?: RelationFetchedListener;
};

function _assertSnapshotScope(
  options: Readonly<
    WorkspaceQetlClientOptions & { snapshot?: VirtualDatasetSnapshot }
  >,
): void {
  const { snapshot, userId, workspaceId } = options;
  if (!snapshot) {
    return;
  }
  const principalMismatch = snapshot.userId !== userId;
  if (principalMismatch || snapshot.workspaceId !== workspaceId) {
    const code = principalMismatch
      ? "principal-mismatch"
      : "workspace-mismatch";
    throw new WorkspaceMembershipDeniedError({ code, workspaceId });
  }
}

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

        const snapshot = query.virtualDatasetSnapshot;
        _assertSnapshotScope({ snapshot, userId, workspaceId });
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
              catalogReaders: _createRebuildingCatalogReaders({
                workspaceId,
                snapshot,
              }),
            })
          : await getClient({ workspaceId, userId });
        return returnType === "parquet"
          ? await client.runQuery({ ...queryOptions, returnType })
          : await client.runQuery<RowObject>({ ...queryOptions, returnType });
      },
    };
  },
}) as IWorkspaceQetlClient;
