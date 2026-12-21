import { reconcileImportedColumns } from "./reconcileImportedColumns";

import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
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
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  LocalDataset,
  LocalDatasetCsvParseOptions,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";
import type { PreparedXlsx } from "@/workers/xlsxSniff/prepareXlsx/prepareXlsx";

/** Source input for a background import job. */
export type BackgroundTranscodeSource =
  | { kind: "csv"; file: File; options: LocalDatasetCsvParseOptions }
  | {
      kind: "xlsx";
      file: File;
      options: LocalDatasetXlsxParseOptions;
      prepared?: PreparedXlsx;
      savedColumns?: readonly DatasetColumn.T[];
    };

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
  lease,
}: {
  datasetId: DatasetId;
  source: BackgroundTranscodeSource;
  lease?: DatasetDuckDbLease;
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
      datasetDuckDbLease: lease,
    });
  }
  return DuckDbClient.loadXlsx({
    tableName: datasetId,
    file: source.file,
    sheet: source.options.sheet,
    hasHeader: source.options.hasHeader,
    rowsToSkip: source.options.rowsToSkip,
    datasetDuckDbLease: lease,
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
  generation,
}: {
  datasetId: DatasetId;
  displayName: string;
  err: unknown;
  generation: number;
}): Promise<void> {
  if (ImportJobsManager.getJob(datasetId)?.generation !== generation) {
    return;
  }
  const message = err instanceof Error ? err.message : String(err);
  const updated = await AvaDexie.DB.LocalDataset.update(datasetId, {
    parseStatus: "failed",
    parseFailedReason: message,
  });
  if (!updated) {
    ImportJobsManager.clearJob(datasetId, generation);
    return;
  }
  ImportJobsManager.markFailed(datasetId, message, generation);
  notifyError({
    title: i18n._(msg`Dataset failed to process`),
    message: i18n._(msg`"${displayName}" could not be parsed.`),
    detail: message,
  });
  _clearSettledJobLater({ datasetId, generation });
}

type RunBackgroundParquetTranscodingParams = {
  datasetId: DatasetId;
  workspaceId: Workspace.Id;
  userId: UserId;
  displayName?: string;
  source: BackgroundTranscodeSource;
};

type CompleteTranscodeOptions = {
  params: RunBackgroundParquetTranscodingParams;
  result: DuckDbLoadCsvResult | DuckDbLoadXlsxResult;
  displayName: string;
  generation: number;
  lease?: DatasetDuckDbLease;
};

type WriteCompletedRowOptions = {
  datasetId: DatasetId;
  isXlsx: boolean;
  result: CompleteTranscodeOptions["result"];
  currentRow?: LocalDataset;
  generation: number;
};

async function _writeCompletedRow({
  datasetId,
  isXlsx,
  result,
  currentRow,
  generation,
}: WriteCompletedRowOptions): Promise<number> {
  const update: Partial<LocalDataset> = {
    ...makeTranscodeCompletionUpdateFromParquet({
      parquetData: result.parquetData,
      isSourcePinned: currentRow?.isSourcePinned,
    }),
    ...(isXlsx
      ? {
          xlsxPhysicalColumns: result.columns.map(
            ({ column_name, column_type }) => {
              return { column_name, column_type };
            },
          ),
        }
      : {}),
  };
  if (!isXlsx) {
    return AvaDexie.DB.LocalDataset.update(datasetId, update);
  }
  return AvaDexie.DB.transaction("rw", AvaDexie.DB.LocalDataset, async () => {
    const row = await AvaDexie.DB.LocalDataset.get(datasetId);
    _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
    if (!row || row.parseStartedAt !== currentRow?.parseStartedAt) {
      throw new Error("Workbook import was discarded");
    }
    return AvaDexie.DB.LocalDataset.update(datasetId, update);
  });
}

async function _publishIfResync({
  params,
  result,
  lease,
}: Pick<
  CompleteTranscodeOptions,
  "params" | "result" | "lease"
>): Promise<void> {
  const { source } = params;
  if (source.kind === "xlsx" && source.savedColumns) {
    const { publishSavedXlsxProjection } =
      await import("./publishSavedXlsxProjection");
    await publishSavedXlsxProjection({
      params,
      result,
      savedColumns: source.savedColumns,
      lease,
    });
  }
}

async function _completeTranscode({
  params,
  result,
  displayName,
  generation,
  lease,
}: CompleteTranscodeOptions): Promise<void> {
  const { datasetId, source } = params;
  const isXlsx = source.kind === "xlsx";
  const currentRow = await AvaDexie.DB.LocalDataset.get(datasetId);
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  if (isXlsx && !currentRow) {
    throw new Error("Workbook import was discarded");
  }
  await _publishIfResync({ params, result, lease });
  const { changedCount } = await reconcileImportedColumns({
    datasetId,
    transcodeColumns: result.columns,
  });
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  const updated = await _writeCompletedRow({
    datasetId,
    isXlsx,
    result,
    currentRow,
    generation,
  });
  if (!updated) {
    ImportJobsManager.clearJob(datasetId, generation);
    if (isXlsx) {
      throw new Error("Workbook import was discarded");
    }
    return;
  }
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  _finishSuccessfulJob({ datasetId, generation, displayName, changedCount });
}

function _finishSuccessfulJob({
  datasetId,
  generation,
  displayName,
  changedCount,
}: {
  datasetId: DatasetId;
  generation: number;
  displayName: string;
  changedCount: number;
}): void {
  ImportJobsManager.markSucceeded(datasetId, generation);
  _notifyTranscodeSuccess({ displayName, changedCount });
  _clearSettledJobLater({ datasetId, generation });
}
function _clearSettledJobLater({
  datasetId,
  generation,
}: {
  datasetId: DatasetId;
  generation: number;
}): void {
  setTimeout(() => {
    ImportJobsManager.clearJob(datasetId, generation);
  }, 2000);
}

function _assertCurrentXlsxJob({
  isXlsx,
  datasetId,
  generation,
}: {
  isXlsx: boolean;
  datasetId: DatasetId;
  generation: number;
}): void {
  if (
    isXlsx &&
    ImportJobsManager.getJob(datasetId)?.generation !== generation
  ) {
    throw new Error("Workbook import was discarded");
  }
}

async function _discardXlsxView({
  datasetId,
  lease,
}: {
  datasetId: DatasetId;
  lease?: DatasetDuckDbLease;
}): Promise<void> {
  await DuckDbClient.dropTableViewAndFile({
    tableOrViewName: datasetId,
    datasetDuckDbLease: lease,
  }).catch(() => {});
  QueryableRelationColumns.forget(datasetId);
}
async function _performTranscode({
  params,
  generation,
  lease,
}: {
  params: RunBackgroundParquetTranscodingParams;
  generation: number;
  lease?: DatasetDuckDbLease;
}): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId } = params;
  const displayName = params.displayName ?? params.source.file.name;
  const isXlsx = params.source.kind === "xlsx";
  try {
    _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
    const started = await AvaDexie.DB.LocalDataset.update(datasetId, {
      parseStatus: "parsing",
      parseStartedAt: Date.now(),
      parseFailedReason: undefined,
    });
    if (!started && isXlsx) {
      throw new Error("Workbook import was discarded");
    }
    const result = await _loadSourceIntoDuckDb({
      datasetId,
      source: params.source,
      lease,
    });
    await _completeTranscode({
      params,
      result,
      displayName,
      generation,
      lease,
    });
    return result;
  } catch (err) {
    if (isXlsx) {
      await _discardXlsxView({ datasetId, lease });
    }
    await _onTranscodeFailure({ datasetId, displayName, err, generation });
    throw err;
  }
}

/** Runs a transcode and publishes only the current generation. */
export async function runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId } = params;
  const generation = ImportJobsManager.startJob({
    datasetId,
    sourceFileSize: params.source.file.size,
  });
  if (params.source.kind === "xlsx") {
    return DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [datasetId],
      operation: (lease) => {
        return _performTranscode({ params, generation, lease });
      },
    });
  }
  return _performTranscode({ params, generation });
}
