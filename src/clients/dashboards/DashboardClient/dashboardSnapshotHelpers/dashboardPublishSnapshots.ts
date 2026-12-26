import { assertIsDefined, prop, propEq, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { match } from "ts-pattern";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { buildDashboardPublishPlan } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/buildDashboardPublishPlan";
import { createDerivedDatasetQueryAssertion } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/createPublishQueryAssertion";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { getColumnReplacementsFromColumns } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { OpenDatasetParquetStorageClient } from "@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { notifyError } from "@/utils/notifications/notify";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetPlan,
  PublishDerivedDataset,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  PreparedPublishSnapshot,
  PublishDatasets,
  StagePublishSnapshotOptions,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { ILogger } from "@avandar/logger";

type SnapshotDatasetOptions = {
  dataset: Dataset.T;
  /** Whether the catalog renames, casts, or converts a stored column. */
  hasColumnReplacements: boolean;
  slice: PublishSliceConfig.T;
  plan: PublishDatasetPlan;
  workspaceId: Dashboard.T["workspaceId"];
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
};

type PreparePublishSnapshotOptions = {
  dashboard: Dashboard.T;
  settings: PublishSettings.T;
  maps: readonly PublishMap[];
  derivedDatasets?: readonly PublishDerivedDataset[];
  workspaceDatasets?: readonly Dataset.T[];
  workspaceDatasetColumns?: readonly DatasetColumn.T[];
};

type UploadDatasetSnapshotOptions = SnapshotDatasetOptions & {
  bucket: SnapshotBucketName;
  dashboardId: Dashboard.Id;
  snapshotRevision: string;
};

type WorkspaceSnapshotQueryOptions = Omit<SnapshotDatasetOptions, "dataset"> & {
  baseSelectExpr: string;
  assertQueryRelations?: QueryRelationAssertion;
  derivedDatasetId?: Dataset.Id;
};

type UploadDashboardSnapshotsOptions = {
  bucket: SnapshotBucketName;
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
  dashboard: Dashboard.T;
  datasets: readonly Dataset.T[];
  logger: ILogger;
  slices: PublishSettings.T["slices"];
  plansByDataset: ReadonlyMap<Dataset.Id, PublishDatasetPlan>;
  snapshotRevision: string;
  derivedSnapshotAssertionContext?: PreparedPublishSnapshot["derivedSnapshotAssertionContext"];
};

async function _runWorkspaceSnapshotQuery(
  options: Readonly<WorkspaceSnapshotQueryOptions>,
): Promise<Blob> {
  const materializedSql = DashboardSliceBuilder.buildSliceSql({
    baseSelectExpr: options.baseSelectExpr,
    plan: options.plan,
  });
  return await WorkspaceQuerySession.runQuery({
    rawSql: materializedSql,
    workspaceId: options.workspaceId,
    returnType: "parquet",
    ...(options.assertQueryRelations
      ? {
          assertQueryRelations: options.assertQueryRelations,
          derivedDatasetId: options.derivedDatasetId,
        }
      : {}),
  });
}

async function _downloadOpenDataSnapshot(
  dataset: Readonly<Dataset.T>,
): Promise<Blob> {
  const localDataset = await LocalDatasetClient.getById({ id: dataset.id });
  if (localDataset?.parseStatus === "ready" && localDataset.parquetData) {
    return localDataset.parquetData;
  }
  const openDataDataset = await OpenDataDatasetClient.getOne(
    where("dataset_id", "eq", dataset.id),
  );
  assertIsDefined(openDataDataset, { name: "openDataDataset" });
  return await OpenDatasetParquetStorageClient.download({
    catalogListingId: openDataDataset.catalogListingId,
  });
}

async function _getVirtualDatasetSnapshotBlob(
  options: Readonly<SnapshotDatasetOptions>,
): Promise<Blob> {
  const virtualDataset = await VirtualDatasetClient.getOne(
    where("dataset_id", "eq", options.dataset.id),
  );
  assertIsDefined(virtualDataset, { name: "virtualDataset" });
  return await _runWorkspaceSnapshotQuery({
    ...options,
    baseSelectExpr: virtualDataset.rawSql,
    ...(options.derivedSnapshotAssertionContext
      ? {
          assertQueryRelations: createDerivedDatasetQueryAssertion({
            ...options.derivedSnapshotAssertionContext,
            workspaceId: options.workspaceId,
            rootDatasetId: options.dataset.id,
            baseSql: virtualDataset.rawSql,
          }),
          derivedDatasetId: options.dataset.id,
        }
      : {}),
  });
}

/**
 * Reads the slice's rows through the same workspace query a dashboard
 * widget runs, so they arrive in their query-facing shape: renamed and cast
 * columns, acquired from a live source when that is where they live.
 */
async function _queryDatasetSnapshotBlob(
  options: Readonly<SnapshotDatasetOptions>,
): Promise<Blob> {
  return await _runWorkspaceSnapshotQuery({
    ...options,
    baseSelectExpr: `SELECT * FROM "${options.dataset.id}"`,
  });
}

/**
 * The parquet a dataset's snapshot is published from.
 *
 * A snapshot is loaded into DuckDB as it is stored, with no renames or casts,
 * so it must already have the column names and types the dashboard's queries
 * use. A stored upload Parquet keeps the original headers and types, so it is
 * copied only when the column catalog changes none of them.
 */
async function _getSnapshotDatasetBlob(
  options: Readonly<SnapshotDatasetOptions>,
): Promise<Blob> {
  const { dataset, slice } = options;
  const canCopyStoredParquet =
    slice.mode === "all_columns" && !options.hasColumnReplacements;
  return await match(dataset.sourceType)
    .with("virtual", () => {
      return _getVirtualDatasetSnapshotBlob(options);
    })
    .with("google_sheets", "postgres_table", () => {
      // Acquired live at query time, so there is no parquet in Storage to
      // copy: every slice is read through the workspace query.
      return _queryDatasetSnapshotBlob(options);
    })
    .with("csv_file", "xlsx_file", "pdf_file", () => {
      // A whole-dataset slice with no renamed or cast column is copied from
      // the parquet already stored for the upload; anything else is queried.
      return canCopyStoredParquet
        ? DatasetParquetStorageClient.downloadDataset({
            workspaceId: options.workspaceId,
            datasetId: dataset.id,
            throwIfNotFound: true,
          })
        : _queryDatasetSnapshotBlob(options);
    })
    .with("open_data", () => {
      return canCopyStoredParquet
        ? _downloadOpenDataSnapshot(dataset)
        : _queryDatasetSnapshotBlob(options);
    })
    // Exhaustive, so a new source type has to choose where its rows come from.
    .exhaustive();
}

async function _uploadDatasetSnapshot(
  options: Readonly<UploadDatasetSnapshotOptions>,
): Promise<void> {
  const parquetBlob = await _getSnapshotDatasetBlob(options);
  await PublicDatasetParquetStorageClient.uploadDataset({
    bucket: options.bucket,
    dashboardId: options.dashboardId,
    snapshotRevision: options.snapshotRevision,
    datasetId: options.dataset.id,
    parquetBlob,
  });
}

async function _getPublishDatasets(
  dashboard: Readonly<Dashboard.T>,
): Promise<PublishDatasets> {
  const candidateIds = getDatasetIdsFromDashboardConfig(dashboard.config);
  const datasets =
    candidateIds.length === 0
      ? []
      : await DatasetClient.getAll({
          where: {
            id: { in: candidateIds as Dataset.Id[] },
            workspace_id: { eq: dashboard.workspaceId },
          },
        });
  const datasetIds = datasets.map(prop("id"));
  const resolvedIds = new Set(datasetIds);
  const missingIds = candidateIds.filter((datasetId) => {
    return !resolvedIds.has(datasetId as Dataset.Id);
  });
  if (missingIds.length > 0) {
    throw new Error(
      `Cannot publish: configured datasets are unavailable or outside this workspace (${missingIds.join(", ")}).`,
    );
  }
  return { datasets, datasetIds };
}

/**
 * The datasets whose stored Parquet differs from what a workspace query
 * reads: a column the catalog renames or casts, by the same rule a workspace
 * query applies when it loads the dataset, or any column a dictionary
 * converts. Their slices are read through the workspace query.
 */
function _getDatasetIdsWithColumnReplacements(
  options: Readonly<{
    columns: readonly DatasetColumn.T[];
    convertedDatasetIds: readonly Dataset.Id[];
  }>,
): ReadonlySet<Dataset.Id> {
  const { columns, convertedDatasetIds } = options;
  return new Set([
    ...columns
      .filter((column) => {
        return getColumnReplacementsFromColumns([column]).length > 0;
      })
      .map(prop("datasetId")),
    ...convertedDatasetIds,
  ]);
}

/**
 * The datasets with a convert binding. Read fresh, not from the query cache:
 * publishing writes what visitors see until the next publish.
 */
async function _getConvertedDatasetIds(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    workspaceId: Dashboard.T["workspaceId"];
  }>,
): Promise<Dataset.Id[]> {
  if (options.datasetIds.length === 0) {
    return [];
  }
  const bindings = await DictionaryBindingClient.getAll({
    where: {
      dataset_id: { in: [...options.datasetIds] },
      mode: { eq: "convert" },
      workspace_id: { eq: options.workspaceId },
    },
  });
  return bindings.map(prop("datasetId"));
}

async function _getPublishDatasetColumns({
  datasetIds,
  workspaceId,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  workspaceId: Dashboard.T["workspaceId"];
}>): Promise<DatasetColumn.T[]> {
  if (datasetIds.length === 0) {
    return [];
  }
  return await DatasetColumnClient.getAll({
    where: {
      dataset_id: { in: [...datasetIds] },
      workspace_id: { eq: workspaceId },
    },
  });
}

/** Validates the dataset files required by a dashboard publication. */
export async function preparePublishSnapshot(
  options: Readonly<PreparePublishSnapshotOptions>,
): Promise<PreparedPublishSnapshot> {
  const { dashboard, settings, maps } = options;
  const { datasets, datasetIds } = await _getPublishDatasets(dashboard);
  const columns = await _getPublishDatasetColumns({
    datasetIds,
    workspaceId: dashboard.workspaceId,
  });
  const plan = buildDashboardPublishPlan({
    dashboard,
    settings,
    maps,
    datasets,
    datasetIds,
    columns,
    derivedDatasets: options.derivedDatasets,
  });
  const convertedDatasetIds = await _getConvertedDatasetIds({
    datasetIds,
    workspaceId: dashboard.workspaceId,
  });
  return {
    plan,
    datasetIdsWithColumnReplacements: _getDatasetIdsWithColumnReplacements({
      columns,
      convertedDatasetIds,
    }),
    datasets,
    datasetIds,
    slices: settings.slices,
    plansByDataset: new Map(
      plan.datasets.map((dataset) => {
        return [dataset.datasetId, dataset];
      }),
    ),
    derivedSnapshotAssertionContext: PublishSettings.hasLimits(settings)
      ? {
          settings,
          datasets: options.workspaceDatasets ?? datasets,
          datasetColumns: options.workspaceDatasetColumns ?? columns,
        }
      : undefined,
  };
}

async function _uploadDashboardSnapshots(
  options: Readonly<UploadDashboardSnapshotsOptions>,
): Promise<void> {
  const uploadResults = await Promise.allSettled(
    options.datasets.map(async (dataset) => {
      const slice = options.slices[dataset.id] ?? PublishSliceConfig.DEFAULT;
      try {
        const plan = options.plansByDataset.get(dataset.id);
        assertIsDefined(plan, {
          name: `publish plan for dataset ${dataset.id}`,
        });
        await _uploadDatasetSnapshot({
          plan,
          bucket: options.bucket,
          dashboardId: options.dashboard.id,
          dataset,
          hasColumnReplacements: options.datasetIdsWithColumnReplacements.has(
            dataset.id,
          ),
          slice,
          snapshotRevision: options.snapshotRevision,
          workspaceId: options.dashboard.workspaceId,
          derivedSnapshotAssertionContext:
            options.derivedSnapshotAssertionContext,
        });
      } catch (error: unknown) {
        if (error instanceof PublishBlockedError) {
          throw error;
        }
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        notifyError({
          title: i18n._(msg`Unable to publish dashboard`),
          message: i18n._(
            msg`Some datasets are not synced online yet or failed to publish. ${errorMessage}`,
          ),
        });
        throw error;
      }
    }),
  );
  const failedUpload = uploadResults.find(propEq("status", "rejected"));
  if (failedUpload?.status === "rejected") {
    throw failedUpload.reason;
  }
}

/** Copies each dependent dataset's parquet into the target snapshot bucket. */
export async function uploadPreparedSnapshots(
  options: Readonly<StagePublishSnapshotOptions & { snapshotRevision: string }>,
): Promise<void> {
  if (options.prepared.datasetIds.length === 0) {
    return;
  }
  if (options.prepared.derivedSnapshotAssertionContext) {
    // Refresh definitions before the concurrent dataset uploads start.
    AvaQueryClient.removeQueries({
      queryKey: [VirtualDatasetClient.getClientName()],
    });
  }
  options.logger.log("Copying dataset parquet blobs to the snapshot bucket", {
    dashboardId: options.dashboard.id,
    dependentDatasetIds: options.prepared.datasetIds,
    uploadBucket: options.bucket,
  });
  await _uploadDashboardSnapshots({
    bucket: options.bucket,
    dashboard: options.dashboard,
    datasetIdsWithColumnReplacements:
      options.prepared.datasetIdsWithColumnReplacements,
    datasets: options.prepared.datasets,
    logger: options.logger,
    slices: options.prepared.slices,
    plansByDataset: options.prepared.plansByDataset,
    snapshotRevision: options.snapshotRevision,
    derivedSnapshotAssertionContext:
      options.prepared.derivedSnapshotAssertionContext,
  });
}
