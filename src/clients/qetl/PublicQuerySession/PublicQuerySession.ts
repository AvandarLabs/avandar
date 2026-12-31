import { createModule } from "@avandar/modules";
import { makePrincipalKeyFromPublicSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { LocalPublicDatasetRawDataClient } from "@/clients/datasets/LocalPublicDatasetRawDataClient/LocalPublicDatasetRawDataClient";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";
import { LocalPublicDatasetRelationCache } from "@/clients/qetl/RelationCache/LocalPublicDatasetRelationCache/LocalPublicDatasetRelationCache";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type {
  PublishedVisibility,
  SnapshotBucketName,
} from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { Module } from "@avandar/modules";
import type { EmptyObject } from "@avandar/utils";

type PublicQetlQueryParams = {
  rawSql: string;
  dashboardId: Dashboard.Id;
  visibility: PublishedVisibility;
  snapshotRevision: string;
};

type CachedClient = {
  client: IQueryMediator;
  publishedDatasetIds: readonly Dataset.Id[];
};

type ClientCache = Record<string, CachedClient>;

function _buildClientCacheKey(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    visibility: PublishedVisibility;
    snapshotRevision: string;
  }>,
): string {
  const { dashboardId, visibility, snapshotRevision } = options;
  return `${dashboardId}/${visibility}/${snapshotRevision}`;
}

function _getReferencedPublishedDatasetIds(
  options: Readonly<{
    publishedDatasetIds: readonly Dataset.Id[];
    rawSql: string;
  }>,
): Dataset.Id[] {
  const referencedDatasetIds = new Set(
    DuckDbSqlAnalyzer.getDatasetIdsFromSqlTableReferences(options.rawSql),
  );
  return options.publishedDatasetIds.filter((datasetId) => {
    return referencedDatasetIds.has(datasetId);
  });
}

function _createPreparePublicDuckDbDatasets(
  owner: Readonly<{
    bucket: SnapshotBucketName;
    dashboardId: Dashboard.Id;
    snapshotRevision: string;
  }>,
) {
  return async ({
    datasetIds,
    datasetDuckDbLease,
  }: Pick<
    Parameters<typeof LocalPublicDatasetRawDataClient.loadDatasetsToMemory>[0],
    "datasetIds" | "datasetDuckDbLease"
  >) => {
    await LocalPublicDatasetRawDataClient.loadDatasetsToMemory({
      ...owner,
      datasetIds,
      datasetDuckDbLease,
    });
    DatasetDuckDbCoordinator.assertPublicSnapshotDatasetOwners({
      datasetIds,
      owner,
    });
  };
}

function _createQetlClient(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dashboardId: Dashboard.Id;
    publishedDatasetIds: readonly Dataset.Id[];
    snapshotRevision: string;
  }>,
): IQueryMediator {
  const { bucket, dashboardId, publishedDatasetIds, snapshotRevision } =
    options;
  const owner = { bucket, dashboardId, snapshotRevision } as const;
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      duckDbReadMode: "public",
      publicSnapshotDuckDbOwner: owner,
      // The snapshot Parquet is written with the names its queries use, the
      // same shape `LocalPublicDatasetRawDataClient` preloads unrenamed. The
      // dataset column catalog is also unreadable to an anonymous visitor.
      datasetColumnSource: "stored",
      getQueryDependencies: async (rawSql) => {
        return _getReferencedPublishedDatasetIds({
          publishedDatasetIds,
          rawSql,
        });
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [...publishedDatasetIds];
      },
      // The public tier, scoped to this exact published snapshot. This is what
      // closes the cross-visibility gap: the read path used to go to
      // `LocalDataset` for every session, so a public query probed the
      // workspace store while writing its own bytes somewhere that was never
      // read back.
      // `LocalPublicDatasetRelationCache` decodes the principal and refuses a
      // workspace-form one, so it cannot serve one even by mistake.
      relationCache: LocalPublicDatasetRelationCache,
      principalKey: makePrincipalKeyFromPublicSession({
        bucket,
        dashboardId,
        snapshotRevision,
      }),
      prepareDuckDbDatasets: _createPreparePublicDuckDbDatasets(owner),
    },
  });
}

async function _getClient(
  options: Readonly<{
    clientCache: ClientCache;
    dashboardId: Dashboard.Id;
    visibility: PublishedVisibility;
    snapshotRevision: string;
  }>,
): Promise<CachedClient> {
  const { clientCache, dashboardId, visibility, snapshotRevision } = options;
  const cacheKey = _buildClientCacheKey(options);
  const cachedClient = clientCache[cacheKey];
  if (cachedClient) {
    return cachedClient;
  }
  const bucket =
    SnapshotStorageUtils.getSnapshotBucketNameFromVisibility(visibility);
  const publishedDatasetIds =
    await PublicDatasetParquetStorageClient.listDatasetIdsForDashboard({
      bucket,
      dashboardId,
      snapshotRevision,
    });
  const createdClient = {
    client: _createQetlClient({
      bucket,
      dashboardId,
      publishedDatasetIds,
      snapshotRevision,
    }),
    publishedDatasetIds,
  };
  clientCache[cacheKey] = createdClient;
  return createdClient;
}

/** Public query client contract for committed dashboard snapshots. */
export type IPublicQetlClient = Module<
  "PublicQuerySession",
  EmptyObject,
  {
    /** Executes one SQL query against the committed snapshot revision. */
    runQuery: <RowObject extends UnknownRow = UnknownRow>(
      params: Readonly<PublicQetlQueryParams>,
    ) => Promise<QueryResult.T<RowObject>>;
  }
>;

/**
 * Executes dashboard queries against their committed snapshot revision.
 * The snapshot's published dataset list supplies the allowed relations.
 * Each query loads its own snapshot under its dataset lease, including when a
 * live workspace query or another snapshot replaces a shared DuckDB table.
 */
export const PublicQuerySession = createModule("PublicQuerySession", {
  builder: () => {
    const clientCache: ClientCache = {};
    return {
      runQuery: async <RowObject extends UnknownRow = UnknownRow>(
        params: Readonly<PublicQetlQueryParams>,
      ): Promise<QueryResult.T<RowObject>> => {
        const { client } = await _getClient({ clientCache, ...params });
        return await client.runQuery<RowObject>({ rawSql: params.rawSql });
      },
    };
  },
}) satisfies IPublicQetlClient;
