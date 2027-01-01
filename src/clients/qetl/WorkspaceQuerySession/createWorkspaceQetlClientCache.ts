import { prop, where } from "@avandar/utils";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { assertWorkspaceRelations } from "@/clients/qetl/assertWorkspaceRelations/assertWorkspaceRelations";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { getConceptRelationPlansFromSql } from "@/clients/qetl/QueryMediator/conceptRelation/getConceptRelationPlansFromSql/getConceptRelationPlansFromSql";
import { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { getRefusableDatasetIdsFromSql } from "@/clients/qetl/WorkspaceQuerySession/getRefusableDatasetIdsFromSql";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ConceptRelationPlan,
  ConceptSpineRestriction,
} from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** Verified workspace and user identity used to key a cached QETL client. */
export type WorkspaceQetlClientOptions = {
  userId: User.Id;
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

type LeaseListOptions = Readonly<{
  clientOptions: Readonly<WorkspaceQetlClientOptions>;
  queryDependencies: readonly Dataset.Id[];
}>;

/** The workspace's datasets, read to lease the ones one query depends on. */
async function _getLeaseDatasets(
  options: LeaseListOptions,
): Promise<Dataset.T[]> {
  return await LocationReadScope.runRefusableRead({
    datasetIds: options.queryDependencies,
    read: () => {
      return DatasetClient.withCache(AvaQueryClient)
        .withEnsureQueryData()
        .getAll(where("workspace_id", "eq", options.clientOptions.workspaceId));
    },
  });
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
 * Concept ids the workspace authorizes for query planning and guarded leases,
 * including coordinate spines needed by nested virtual queries. Read with
 * `withFetchQuery` so invalidation and staleness take effect on owner changes,
 * and never reached by a query that names no concept and no virtual dataset.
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

/**
 * Plans the concepts a statement names. Any request the plan makes that the
 * server refuses ends location access, whichever list or record it was for.
 */
async function _planWorkspaceConceptRelations(
  options: Readonly<{
    clientOptions: WorkspaceQetlClientOptions;
    rawSql: string;
    conceptSpineRestrictions: readonly ConceptSpineRestriction[];
  }>,
): Promise<ConceptRelationPlan[]> {
  const { clientOptions, rawSql, conceptSpineRestrictions } = options;
  const { workspaceId } = clientOptions;
  try {
    return await LocationReadScope.runRefusableRead({
      datasetIds: getRefusableDatasetIdsFromSql({ rawSql, workspaceId }),
      read: () => {
        return getConceptRelationPlansFromSql({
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
      },
    });
  } catch (error) {
    if (error instanceof ConceptRelationDeniedError) {
      if (error.deniedDatasetIds.length > 0) {
        error.deniedDatasetIds.forEach((datasetId) => {
          LocationReadScope.revoke(datasetId);
        });
      } else {
        LocationReadScope.revokeWorkspace(workspaceId);
      }
    }
    throw error;
  }
}

/**
 * The concept ids a guarded query must hold leases for. Only a query that
 * reads a virtual dataset can reach a concept through nested SQL.
 */
async function _getWorkspaceDuckDbLeaseConceptIds(
  options: LeaseListOptions,
): Promise<Concept.Id[]> {
  const { clientOptions, queryDependencies } = options;
  const datasets = await _getLeaseDatasets(options);
  const readsVirtualDataset = datasets.some((dataset) => {
    return (
      dataset.sourceType === "virtual" && queryDependencies.includes(dataset.id)
    );
  });
  return readsVirtualDataset
    ? await LocationReadScope.runRefusableRead({
        datasetIds: queryDependencies,
        read: () => {
          return _getAllWorkspaceConceptIds(clientOptions);
        },
      })
    : [];
}

/** Authorizes the datasets a query names, then the ones it expands to. */
function _makeDependencyPolicy(
  workspaceId: Workspace.Id,
): Pick<QetlRunnerOptions, "getQueryDependencies" | "assertQueryDependencies"> {
  return {
    getQueryDependencies: async (rawSql) => {
      return await assertWorkspaceRelations({
        workspaceId,
        referencedDatasetIds:
          DuckDbSqlAnalyzer.getReadDatasetIdsFromSql(rawSql),
      });
    },
    assertQueryDependencies: async (datasetIds) => {
      return await assertWorkspaceRelations({
        workspaceId,
        referencedDatasetIds: datasetIds,
      });
    },
  };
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
      ..._makeDependencyPolicy(options.workspaceId),
      planConceptRelations: async ({ rawSql, conceptSpineRestrictions }) => {
        return await _planWorkspaceConceptRelations({
          clientOptions: options,
          rawSql,
          conceptSpineRestrictions,
        });
      },
      getDuckDbLeaseDatasetIds: async (queryDependencies) => {
        const datasets = await _getLeaseDatasets({
          clientOptions: options,
          queryDependencies,
        });
        return datasets.map(prop("id"));
      },
      getDuckDbLeaseConceptIds: async (queryDependencies) => {
        return await _getWorkspaceDuckDbLeaseConceptIds({
          clientOptions: options,
          queryDependencies,
        });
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

/**
 * Builds the generation- and epoch-evicted workspace mediator cache used by
 * `WorkspaceQuerySession` so each verified `(workspaceId, userId)` pair gets
 * an isolated `IQueryMediator` that is invalidated on session or workspace
 * revocation.
 */
export function createWorkspaceQetlClientCache(): (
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
