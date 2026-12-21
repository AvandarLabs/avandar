import { makeMap } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import {
  notifyError,
  notifySuccess,
  notifyWarning,
} from "@/utils/notifications/notify";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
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
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

type BackgroundTranscodeSource =
  | { kind: "csv"; file: File; options: LocalDatasetCsvParseOptions }
  | {
      kind: "xlsx";
      file: File;
      options: LocalDatasetXlsxParseOptions;
      prepared?: PreparedXlsx;
    };

/**
 * The columns background transcoding may reconcile, by original name. A
 * keep-original copy shares its converted column's original name but is not
 * a column of the file, so it is left out and never shadows the column it
 * copies.
 */
export function getReconcilableColumnsByOriginalName(
  columns: readonly DatasetColumn.T[],
): Map<string, DatasetColumn.T> {
  return makeMap(
    columns.filter((column) => {
      return column.dictionaryBindingId === undefined;
    }),
    { key: "originalName" },
  );
}

async function _loadReconcilableColumns(
  datasetId: DatasetId,
): Promise<DatasetColumn.T[] | undefined> {
  // Lazy import to avoid a circular module load; these clients pull in
  // LocalDatasetClient transitively for cloud-fetch fallbacks.
  const { DatasetClient } =
    await import("@/clients/datasets/DatasetClient/DatasetClient");
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");

  let existingDataset;
  try {
    existingDataset = await DatasetClient.getOne({
      where: { id: { eq: datasetId } },
    });
  } catch {
    return undefined;
  }
  if (!existingDataset) {
    return undefined;
  }

  try {
    const existingColumns = await DatasetColumnClient.getAll({
      where: { dataset_id: { eq: datasetId } },
    });
    return existingColumns && existingColumns.length > 0
      ? existingColumns
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reconciles the background parquet transcoding's authoritative column
 * schema against the Dataset's stored `detectedDataType`.
 */
async function _reconcileColumns(params: {
  datasetId: DatasetId;
  transcodeColumns: DuckDbColumnSchema[];
}): Promise<{ changedCount: number }> {
  const existingColumns = await _loadReconcilableColumns(params.datasetId);
  if (!existingColumns) {
    return { changedCount: 0 };
  }
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");
  const byName = getReconcilableColumnsByOriginalName(existingColumns);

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
  if (source.prepared) {
    return DuckDbClient.loadPreparedXlsx({
      tableName: datasetId,
      prepared: source.prepared,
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
  const updated = await AvaDexie.DB.LocalDataset.update(datasetId, {
    parseStatus: "failed",
    parseFailedReason: message,
  });
  if (!updated) {
    ImportJobsManager.clearJob(datasetId);
    return;
  }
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

async function _completeTranscode({
  params,
  result,
  displayName,
}: {
  params: RunBackgroundParquetTranscodingParams;
  result: DuckDbLoadCsvResult | DuckDbLoadXlsxResult;
  displayName: string;
}): Promise<void> {
  const { datasetId } = params;
  const currentRow = await AvaDexie.DB.LocalDataset.get(datasetId);
  const updated = await AvaDexie.DB.LocalDataset.update(
    datasetId,
    makeTranscodeCompletionUpdateFromParquet({
      parquetData: result.parquetData,
      isSourcePinned: currentRow?.isSourcePinned,
    }),
  );
  if (!updated) {
    ImportJobsManager.clearJob(datasetId);
    return;
  }
  const { changedCount } = await _reconcileColumns({
    datasetId,
    transcodeColumns: result.columns,
  });
  if (
    params.source.kind === "xlsx" &&
    !(await AvaDexie.DB.LocalDataset.get(datasetId))
  ) {
    ImportJobsManager.clearJob(datasetId);
    return;
  }
  ImportJobsManager.markSucceeded(datasetId);
  _notifyTranscodeSuccess({ displayName, changedCount });
  // Hold the terminal job entry briefly so the upload coordinator can
  // observe success before the entry disappears.
  setTimeout(() => {
    ImportJobsManager.clearJob(datasetId);
  }, 2000);
}

/**
 * The background parquet transcoding engine. Updates the LocalDataset row
 * through its parsing -> ready lifecycle, drives the DuckDB transcode,
 * reconciles columns, and emits the success / failure toast.
 */
export async function runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId } = params;
  const startedAt = Date.now();
  const displayName = params.displayName ?? params.source.file.name;

  const started = await AvaDexie.DB.LocalDataset.update(datasetId, {
    parseStatus: "parsing",
    parseStartedAt: startedAt,
    parseFailedReason: undefined,
  });
  if (!started && params.source.kind === "xlsx") {
    throw new Error("Workbook import was discarded");
  }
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
    await _completeTranscode({ params, result, displayName });
    return result;
  } catch (err) {
    await _onTranscodeFailure({ datasetId, displayName, err });
    throw err;
  }
}
