import { makeMap } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import { UploadsInProgress } from "@/lib/offline/UploadsInProgress/UploadsInProgress";
import {
  notifyError,
  notifySuccess,
  notifyWarning,
} from "@/utils/notifications/notify";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  DuckDbColumnSchema,
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  LocalDataset,
  LocalDatasetCsvParseOptions,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";

type BackgroundTranscodeSource =
  | { kind: "csv"; file: File; options: LocalDatasetCsvParseOptions }
  | { kind: "xlsx"; file: File; options: LocalDatasetXlsxParseOptions };

/**
 * Maps the stored catalog columns that background upload reconciliation may
 * update, keyed by `originalName`.
 *
 * Used by background Parquet transcoding so bound location output columns
 * and keep-original dictionary copies are excluded before mapping and never
 * shadow a physical column that shares their original name.
 */
export function getReconcilableColumnsByOriginalName({
  columns,
  binding,
}: Readonly<{
  columns: readonly DatasetColumn.T[];
  binding: Readonly<
    Pick<
      DatasetGeocodingBinding.T,
      "latitudeColumnId" | "longitudeColumnId" | "matchColumnId"
    >
  > | null;
}>): Map<string, DatasetColumn.T> {
  return makeMap(
    getStoredDatasetColumns({ columns, binding }).filter((column) => {
      return column.dictionaryBindingId === undefined;
    }),
    { key: "originalName" },
  );
}

/**
 * Runs one server read about the dataset, which ends location access when the
 * server refuses it. Imported lazily for the same reason as the clients.
 */
async function _runDatasetRead<Data>(
  options: Readonly<{ datasetId: DatasetId; read: () => Promise<Data> }>,
): Promise<Data> {
  const { LocationReadScope } =
    await import("@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope");
  return await LocationReadScope.runRefusableRead({
    datasetIds: [options.datasetId],
    read: options.read,
  });
}

async function _readColumnsAndBinding(datasetId: DatasetId) {
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");
  const { DatasetGeocodingBindingClient } =
    await import("@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient");
  return await Promise.all([
    _runDatasetRead({
      datasetId,
      read: () => {
        return DatasetColumnClient.getAll({
          where: { dataset_id: { eq: datasetId } },
        });
      },
    }),
    _runDatasetRead({
      datasetId,
      read: () => {
        return DatasetGeocodingBindingClient.getByDatasetId({ datasetId });
      },
    }),
  ]);
}

async function _loadReconcilableColumns(datasetId: DatasetId): Promise<
  | Readonly<{
      columns: readonly DatasetColumn.T[];
      binding: DatasetGeocodingBinding.T | null;
    }>
  | undefined
> {
  try {
    // Lazy import to avoid a circular module load. The catalog clients pull
    // in LocalDatasetClient transitively for cloud-fetch fallbacks.
    const { DatasetClient } =
      await import("@/clients/datasets/DatasetClient/DatasetClient");

    const existingDataset = await _runDatasetRead({
      datasetId,
      read: () => {
        return DatasetClient.getOne({ where: { id: { eq: datasetId } } });
      },
    });
    if (!existingDataset) {
      return undefined;
    }
    const [existingColumns, locationSettings] =
      await _readColumnsAndBinding(datasetId);
    if (!existingColumns || existingColumns.length === 0) {
      return undefined;
    }
    return {
      columns: existingColumns,
      binding: locationSettings ?? null,
    };
  } catch {
    return undefined;
  }
}

/**
 * Reconciles the background parquet transcoding's authoritative column
 * schema against the Dataset's stored `detectedDataType`, skipping
 * reconciliation when the catalog or location settings cannot be verified.
 */
async function _reconcileColumns(
  params: Readonly<{
    datasetId: DatasetId;
    transcodeColumns: readonly DuckDbColumnSchema[];
  }>,
): Promise<{ changedCount: number }> {
  const loaded = await _loadReconcilableColumns(params.datasetId);
  if (!loaded) {
    return { changedCount: 0 };
  }
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");
  const byName = getReconcilableColumnsByOriginalName({
    columns: loaded.columns,
    binding: loaded.binding,
  });

  let changedCount = 0;
  for (const detected of params.transcodeColumns) {
    const existing = byName.get(detected.column_name);
    if (!existing || existing.detectedDataType === detected.column_type) {
      continue;
    }
    try {
      await DatasetColumnClient.update({
        id: existing.id,
        data: { detectedDataType: detected.column_type },
      });
      changedCount += 1;
    } catch {
      // Best-effort: surface the discrepancy via the toast even if the
      // write fails.
      changedCount += 1;
    }
  }
  return { changedCount };
}

/**
 * Builds the Dexie update applied once the parquet transcode succeeds.
 *
 * For a pinned row (a retained original, e.g. a PDF) `sourceBytes` must be
 * left untouched. For an unpinned row `sourceBytes` was only a resume cache,
 * so it is cleared once parquet has landed.
 */
export function makeTranscodeCompletionUpdateFromParquet(params: {
  parquetData: Blob;
  isSourcePinned: boolean | undefined;
}): Partial<LocalDataset> {
  const base = {
    parquetData: params.parquetData,
    parseStatus: "ready" as const,
    parseFailedReason: undefined,
  };
  if (params.isSourcePinned) {
    return base;
  }
  return {
    ...base,
    sourceBytes: undefined,
    lastSourceAccessedAt: undefined,
  };
}

function _loadSourceIntoDuckDb({
  datasetId,
  source,
}: {
  datasetId: DatasetId;
  source: BackgroundTranscodeSource;
}): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  if (source.kind === "csv") {
    return DuckDbClient.loadCsv({
      tableName: datasetId,
      file: source.file,
      numRowsToSkip: source.options.numRowsToSkip,
      delimiter: source.options.delimiter,
    });
  }
  return DuckDbClient.loadXlsx({
    tableName: datasetId,
    file: source.file,
    sheet: source.options.sheet,
    hasHeader: source.options.hasHeader,
    rowsToSkip: source.options.rowsToSkip,
  });
}

function _notifyTranscodeSuccess({
  displayName,
  changedCount,
}: {
  displayName: string;
  changedCount: number;
}): void {
  notifySuccess({
    title: i18n._(msg`Dataset ready`),
    message: i18n._(
      msg`"${displayName}" finished processing and is ready to use.`,
    ),
  });
  if (changedCount <= 0) {
    return;
  }
  notifyWarning({
    title: i18n._(msg`Column types updated`),
    message:
      changedCount === 1
        ? i18n._(
            msg`Detected column types for 1 column in "${displayName}" differed from the import preview and have been overwritten with the actual values.`,
          )
        : i18n._(
            msg`Detected column types for ${changedCount} columns in "${displayName}" differed from the import preview and have been overwritten with the actual values.`,
          ),
  });
}

async function _onTranscodeFailure({
  datasetId,
  displayName,
  err,
}: {
  datasetId: DatasetId;
  displayName: string;
  err: unknown;
}): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);
  await AvaDexie.DB.LocalDataset.update(datasetId, {
    parseStatus: "failed",
    parseFailedReason: message,
  });
  ImportJobsManager.markFailed(datasetId, message);
  notifyError({
    title: i18n._(msg`Dataset failed to process`),
    message: i18n._(msg`"${displayName}" could not be parsed.`),
    detail: message,
  });
  setTimeout(() => {
    ImportJobsManager.clearJob(datasetId);
  }, 2000);
}

/** Inputs for `runBackgroundParquetTranscoding`. */
type RunBackgroundParquetTranscodingParams = {
  datasetId: DatasetId;
  workspaceId: Workspace.Id;
  userId: UserId;
  displayName?: string;
  source: BackgroundTranscodeSource;
};

/**
 * The background parquet transcoding engine. Updates the LocalDataset row
 * through its parsing -> ready lifecycle, drives the DuckDB transcode,
 * reconciles columns, and emits the success / failure toast.
 */
async function _runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId } = params;
  const startedAt = Date.now();
  const displayName = params.displayName ?? params.source.file.name;

  await AvaDexie.DB.LocalDataset.update(datasetId, {
    parseStatus: "parsing",
    parseStartedAt: startedAt,
    parseFailedReason: undefined,
  });
  ImportJobsManager.startJob({
    datasetId,
    sourceFileSize: params.source.file.size,
    startedAt,
  });

  try {
    const result = await _loadSourceIntoDuckDb({
      datasetId,
      source: params.source,
    });
    const currentRow = await AvaDexie.DB.LocalDataset.get(datasetId);
    await AvaDexie.DB.LocalDataset.update(
      datasetId,
      makeTranscodeCompletionUpdateFromParquet({
        parquetData: result.parquetData,
        isSourcePinned: currentRow?.isSourcePinned,
      }),
    );
    const { changedCount } = await _reconcileColumns({
      datasetId,
      transcodeColumns: result.columns,
    });
    ImportJobsManager.markSucceeded(datasetId);
    _notifyTranscodeSuccess({ displayName, changedCount });
    // Hold the terminal job entry briefly so the upload coordinator can
    // observe success before the entry disappears.
    setTimeout(() => {
      ImportJobsManager.clearJob(datasetId);
    }, 2000);
    return result;
  } catch (err) {
    await _onTranscodeFailure({ datasetId, displayName, err });
    throw err;
  }
}

/** Tracks a background conversion until its result or failure is settled. */
export function runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  return UploadsInProgress.track(_runBackgroundParquetTranscoding(params));
}
