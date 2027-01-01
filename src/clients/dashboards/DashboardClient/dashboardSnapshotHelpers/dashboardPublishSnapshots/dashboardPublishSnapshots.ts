import { assertIsDefined, makeIdLookupMap, prop, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { match } from "ts-pattern";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { capturePublishAccess } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/capturePublishAccess";
import { planDashboardPublishDatasets } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/planDashboardPublishDatasets";
import { createDerivedDatasetQueryAssertion } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/publishQueryAssertionHelpers";
import { getSnapshotReplacementMetadata } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/snapshotReplacementMetadata";
import { INCOMPLETE_LOCATION_SOURCES_MESSAGE } from "@/clients/dashboards/DashboardClient/incompleteLocationSourcesMessage";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { OpenDatasetParquetStorageClient } from "@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient";
import { PublicDatasetParquetStorageClient } from "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  PreparePublishSnapshotOptions,
  SnapshotDatasetOptions,
  UploadDashboardSnapshotsOptions,
  WorkspaceSnapshotQueryOptions,
} from "./dashboardPublishSnapshots.types";
import type {
  PreparedPublishSnapshot,
  PublishAccess,
  PublishDatasets,
  StagePublishSnapshotOptions,
} from "@/clients/dashboards/DashboardClient/DashboardClient.types";
import type { LocationSourcesReadListener } from "@/clients/qetl/QueryMediator/QueryMediator.types";

async function _runWorkspaceSnapshotQuery(
  options: Readonly<WorkspaceSnapshotQueryOptions>,
): Promise<Blob> {
  const materializedSql = DashboardSliceBuilder.buildSliceSql({
    baseSelectExpr: options.baseSelectExpr,
    plan: options.plan,
    requiredOutputColumns: options.requiredOutputColumns,
  });
  return await WorkspaceQuerySession.runQuery({
    rawSql: materializedSql,
    workspaceId: options.workspaceId,
    returnType: "parquet",
    requireCompleteLocationSources: true,
    onLocationSourcesRead: options.onLocationSourcesRead,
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
  const openDataDataset = await LocationReadScope.runRefusableRead({
    datasetIds: [dataset.id],
    read: () => {
      return OpenDataDatasetClient.getOne(
        where("dataset_id", "eq", dataset.id),
      );
    },
  });
  assertIsDefined(openDataDataset, { name: "openDataDataset" });
  return await LocationReadScope.runRefusableRead({
    datasetIds: [dataset.id],
    read: () => {
      return OpenDatasetParquetStorageClient.download({
        catalogListingId: openDataDataset.catalogListingId,
      });
    },
  });
}

async function _getVirtualDatasetSnapshotBlob(
  options: Readonly<SnapshotDatasetOptions>,
): Promise<Blob> {
  const virtualDataset = await LocationReadScope.runRefusableRead({
    datasetIds: [options.dataset.id],
    read: () => {
      return VirtualDatasetClient.getOne(
        where("dataset_id", "eq", options.dataset.id),
      );
    },
  });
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
 * widget runs, so they arrive in their query-facing shape: renamed, cast,
 * converted, and filled location columns, acquired from a live source when
 * that is where they live.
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
 * A snapshot is loaded into DuckDB as it is stored, with no renames, casts,
 * conversions, or filled location columns, so it must already have the
 * query-facing columns the dashboard reads. A stored upload Parquet keeps
 * only the original columns, so it is copied only when nothing replaces or
 * fills columns.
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
      // A whole-dataset slice with no replaced, converted, or filled columns
      // is copied from the stored upload parquet; anything else is queried.
      return canCopyStoredParquet
        ? LocationReadScope.runRefusableRead({
            datasetIds: [dataset.id],
            read: () => {
              return DatasetParquetStorageClient.downloadDataset({
                workspaceId: options.workspaceId,
                datasetId: dataset.id,
                throwIfNotFound: true,
              });
            },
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

/**
 * Loads the charted datasets, and notes the access that they and every dataset
 * the maps read, directly or through a saved query, are published under.
 */
async function _getPublishDatasets({
  dashboard,
  maps,
  derivedDatasets = [],
}: Readonly<PreparePublishSnapshotOptions>): Promise<PublishDatasets> {
  const candidateIds = getDatasetIdsFromDashboardConfig(dashboard.config);
  const sourceReads = [
    ...maps.flatMap(prop("reads")),
    ...derivedDatasets.flatMap(prop("sourceReads")),
  ];
  const access = capturePublishAccess([
    ...candidateIds,
    ...sourceReads.map(prop("datasetId")),
  ]);
  const datasets =
    candidateIds.length === 0
      ? []
      : await LocationReadScope.runRefusableRead({
          datasetIds: candidateIds,
          read: () => {
            return DatasetClient.getAll({
              where: {
                id: { in: candidateIds },
                workspace_id: { eq: dashboard.workspaceId },
              },
            });
          },
        });
  const datasetIds = datasets.map(prop("id"));
  const resolvedIds = new Set(datasetIds);
  const missingIds = candidateIds.filter((datasetId) => {
    return !resolvedIds.has(datasetId);
  });
  if (missingIds.length > 0) {
    throw new Error(
      `Cannot publish: configured datasets are unavailable or outside this workspace (${missingIds.join(", ")}).`,
    );
  }
  return { ...access, datasets, datasetIds };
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
  return await LocationReadScope.runRefusableRead({
    datasetIds,
    read: () => {
      return DatasetColumnClient.getAll({
        where: {
          dataset_id: { in: [...datasetIds] },
          workspace_id: { eq: workspaceId },
        },
      });
    },
  });
}

/** Validates the dataset files required by a dashboard publication. */
export async function preparePublishSnapshot(
  options: Readonly<PreparePublishSnapshotOptions>,
): Promise<PreparedPublishSnapshot> {
  const { dashboard, settings, maps } = options;
  const publishDatasets = await _getPublishDatasets(options);
  const { datasets, datasetIds } = publishDatasets;
  const columns = await _getPublishDatasetColumns({
    datasetIds,
    workspaceId: dashboard.workspaceId,
  });
  const plan = planDashboardPublishDatasets({
    dashboard,
    settings,
    maps,
    datasets,
    datasetIds,
    columns,
    derivedDatasets: options.derivedDatasets,
  });
  const {
    datasetIdsWithColumnReplacements,
    requiredLocationOutputsByDatasetId,
  } = await getSnapshotReplacementMetadata({
    columns,
    datasetIds,
    workspaceId: dashboard.workspaceId,
  });
  return {
    ...publishDatasets,
    plan,
    datasetIdsWithColumnReplacements,
    requiredLocationOutputsByDatasetId,
    slices: settings.slices,
    plansByDataset: makeIdLookupMap(plan.datasets, { key: "datasetId" }),
    derivedSnapshotAssertionContext: PublishSettings.hasLimits(settings)
      ? {
          settings,
          datasets: options.workspaceDatasets ?? datasets,
          datasetColumns: options.workspaceDatasetColumns ?? columns,
        }
      : undefined,
  };
}

type MaterializedSnapshot = Readonly<{
  datasetId: Dataset.Id;
  parquetBlob: Blob;
}>;

async function _materializeDashboardSnapshot({
  options,
  dataset,
  onLocationSourcesRead,
}: Readonly<{
  options: Readonly<UploadDashboardSnapshotsOptions>;
  dataset: Dataset.T;
  onLocationSourcesRead: LocationSourcesReadListener;
}>): Promise<MaterializedSnapshot> {
  const slice = options.slices[dataset.id] ?? PublishSliceConfig.DEFAULT;
  const plan = options.plansByDataset.get(dataset.id);
  assertIsDefined(plan, { name: `publish plan for dataset ${dataset.id}` });
  const parquetBlob = await _getSnapshotDatasetBlob({
    plan,
    dataset,
    hasColumnReplacements: options.datasetIdsWithColumnReplacements.has(
      dataset.id,
    ),
    requiredOutputColumns:
      options.requiredLocationOutputsByDatasetId[dataset.id],
    slice,
    workspaceId: options.dashboard.workspaceId,
    derivedSnapshotAssertionContext: options.derivedSnapshotAssertionContext,
    onLocationSourcesRead,
  });
  return { datasetId: dataset.id, parquetBlob };
}

function _uploadFailureMessage(error: unknown): string {
  if (error instanceof IncompleteLocationSourcesError) {
    Logger.error(error, { devMsg: "Reading snapshot locations failed" });
    return i18n._(INCOMPLETE_LOCATION_SOURCES_MESSAGE);
  }
  const errorMessage = error instanceof Error ? error.message : String(error);
  return i18n._(
    msg`Some datasets are not synced online yet or failed to publish. ${errorMessage}`,
  );
}

function _notifyUploadFailure(error: unknown): void {
  notifyError({
    title: i18n._(msg`Unable to publish dashboard`),
    message: _uploadFailureMessage(error),
  });
}

/**
 * Waits for every step to settle, then rejects with the publish blockers of
 * all of them, or with the first other failure.
 */
async function _settleSnapshotSteps<Result>(
  steps: ReadonlyArray<Promise<Result>>,
): Promise<Result[]> {
  const settled = await Promise.allSettled(steps);
  const errors = settled.flatMap((result): unknown[] => {
    return result.status === "rejected" ? [result.reason] : [];
  });
  const blockers = errors.flatMap((error) => {
    return error instanceof PublishBlockedError ? error.blockers : [];
  });
  if (blockers.length > 0) {
    throw new PublishBlockedError(blockers);
  }
  if (errors.length > 0) {
    errors.forEach(_notifyUploadFailure);
    throw errors[0];
  }
  return settled.flatMap((result) => {
    return result.status === "fulfilled" ? [result.value] : [];
  });
}

/**
 * Throws when access to a charted dataset, to one the maps read, or to a
 * source a snapshot query has read is no longer the access it was read under.
 * `uploadPreparedSnapshots` calls it before the first dataset upload, and
 * `publishDashboard` before the map uploads and before the commit.
 */
export function assertPublishAccessCurrent({
  isAccessCurrent,
}: Readonly<Pick<PublishAccess, "isAccessCurrent">>): void {
  if (!isAccessCurrent()) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
}

/**
 * Reads every snapshot before writing any of them, so a dataset that cannot
 * be published leaves storage untouched. A snapshot query's own check covers
 * only what its SQL reads, so the publish's own access is checked too. Each
 * query's check is recorded, since access can still end while files upload.
 */
async function _uploadDashboardSnapshots(
  options: Readonly<UploadDashboardSnapshotsOptions>,
): Promise<void> {
  const sourceAssertions: Array<() => void> = [];
  const snapshots = await _settleSnapshotSteps(
    options.datasets.map((dataset) => {
      return _materializeDashboardSnapshot({
        options,
        dataset,
        onLocationSourcesRead: (assertSourcesCurrent) => {
          sourceAssertions.push(assertSourcesCurrent);
          options.recordSourcesRead(assertSourcesCurrent);
        },
      });
    }),
  );
  sourceAssertions.forEach((assertSourcesCurrent) => {
    assertSourcesCurrent();
  });
  assertPublishAccessCurrent(options);
  await _settleSnapshotSteps(
    snapshots.map(({ datasetId, parquetBlob }) => {
      return PublicDatasetParquetStorageClient.uploadDataset({
        bucket: options.bucket,
        dashboardId: options.dashboard.id,
        snapshotRevision: options.snapshotRevision,
        datasetId,
        parquetBlob,
      });
    }),
  );
}

/** Copies each dependent dataset's parquet into the target snapshot bucket. */
export async function uploadPreparedSnapshots(
  options: Readonly<StagePublishSnapshotOptions & { snapshotRevision: string }>,
): Promise<void> {
  if (options.prepared.datasetIds.length === 0) {
    return;
  }
  // Refresh definitions before the concurrent dataset reads start.
  AvaQueryClient.removeQueries({
    queryKey: [VirtualDatasetClient.getClientName()],
  });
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
    isAccessCurrent: options.prepared.isAccessCurrent,
    recordSourcesRead: options.prepared.recordSourcesRead,
    logger: options.logger,
    slices: options.prepared.slices,
    plansByDataset: options.prepared.plansByDataset,
    requiredLocationOutputsByDatasetId:
      options.prepared.requiredLocationOutputsByDatasetId,
    snapshotRevision: options.snapshotRevision,
    derivedSnapshotAssertionContext:
      options.prepared.derivedSnapshotAssertionContext,
  });
}
