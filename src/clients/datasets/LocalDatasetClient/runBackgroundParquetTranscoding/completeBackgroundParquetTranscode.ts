import { pickProps } from "@avandar/utils";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { LocalDatasetSourceCache } from "../LocalDatasetSourceCache";
import { ReconcileImportedColumns } from "../ReconcileImportedColumns/ReconcileImportedColumns";
import { SettleImportJob } from "../SettleImportJob";
import { assertCurrentXlsxJob } from "./assertCurrentXlsxJob";
import { makeTranscodeCompletionUpdateFromParquet } from "./makeTranscodeCompletionUpdateFromParquet";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { RunBackgroundParquetTranscodingParams } from "./runBackgroundParquetTranscoding.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";

/** Inputs needed to persist a finished parquet transcode. */
export type CompleteTranscodeOptions = {
  params: RunBackgroundParquetTranscodingParams;
  result: DuckDbLoadCsvResult | DuckDbLoadXlsxResult;
  displayName: string;
  generation: number;
  lease?: DatasetDuckDbLease;
};

type WriteCompletedRowOptions = {
  datasetId: Dataset.Id;
  isXlsx: boolean;
  result: CompleteTranscodeOptions["result"];
  currentRow?: LocalDataset;
  owner?: string;
  signal?: AbortSignal;
};

async function _writeCompletedRow({
  datasetId,
  isXlsx,
  result,
  currentRow,
  owner,
  signal,
}: WriteCompletedRowOptions): Promise<number> {
  const update: Partial<LocalDataset> = {
    ...makeTranscodeCompletionUpdateFromParquet({
      parquetData: result.parquetData,
      isSourcePinned: currentRow?.isSourcePinned,
    }),
    ...(isXlsx
      ? {
          xlsxPhysicalColumns: result.columns.map(
            pickProps(["column_name", "column_type"]),
          ),
        }
      : {}),
  };
  return owner
    ? LocalDatasetSourceCache.updateOwnedWorkbook({
        datasetId,
        owner,
        update,
        signal,
      })
    : AvaDexie.DB.LocalDataset.update(datasetId, update);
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
      await import("../publishSavedXlsxProjection");
    await publishSavedXlsxProjection({
      params,
      result,
      savedColumns: source.savedColumns,
      lease,
    });
  }
}

async function _reconcileCompletedColumns({
  params,
  result,
  isXlsx,
  generation,
}: {
  params: CompleteTranscodeOptions["params"];
  result: CompleteTranscodeOptions["result"];
  isXlsx: boolean;
  generation: number;
}): Promise<number> {
  const { datasetId } = params;
  const { changedCount } =
    await ReconcileImportedColumns.reconcileImportedColumns({
      datasetId,
      transcodeColumns: result.columns,
    });
  params.signal?.throwIfAborted();
  assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  return changedCount;
}

async function _readCurrentTranscodeRow({
  datasetId,
  owner,
}: {
  datasetId: Dataset.Id;
  owner?: string;
}): Promise<LocalDataset | undefined> {
  return owner
    ? LocalDatasetSourceCache.readOwnedWorkbook({ datasetId, owner })
    : AvaDexie.DB.LocalDataset.get(datasetId);
}

type FinishCompletedTranscodeOptions = {
  params: CompleteTranscodeOptions["params"];
  result: CompleteTranscodeOptions["result"];
  displayName: string;
  generation: number;
  isXlsx: boolean;
  owner?: string;
  currentRow?: LocalDataset;
  changedCount: number;
};

async function _finishCompletedTranscode({
  params,
  result,
  displayName,
  generation,
  isXlsx,
  owner,
  currentRow,
  changedCount,
}: FinishCompletedTranscodeOptions): Promise<void> {
  const { datasetId } = params;
  const updated = await _writeCompletedRow({
    datasetId,
    isXlsx,
    result,
    currentRow,
    owner,
    signal: params.signal,
  });
  if (!updated) {
    ImportJobsManager.clearJob(datasetId, generation);
    if (isXlsx) {
      throw new Error("Workbook import was discarded");
    }
    return;
  }
  // The ready write committed. Caller cancellation cannot undo it, but
  // an explicit drop still invalidates this generation.
  assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  SettleImportJob.finishSuccessfulJob({
    datasetId,
    generation,
    displayName,
    changedCount,
  });
}

/**
 * Persists a finished parquet transcode and settles the import job.
 *
 * Called only by `runBackgroundParquetTranscoding`.
 */
export async function completeBackgroundParquetTranscode({
  params,
  result,
  displayName,
  generation,
  lease,
}: CompleteTranscodeOptions): Promise<void> {
  const { datasetId, source } = params;
  const isXlsx = source.kind === "xlsx";
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  const currentRow = await _readCurrentTranscodeRow({ datasetId, owner });
  params.signal?.throwIfAborted();
  assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  await _publishIfResync({ params, result, lease });
  if (owner) {
    await LocalDatasetSourceCache.readOwnedWorkbook({ datasetId, owner });
  }
  params.signal?.throwIfAborted();
  assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  const changedCount = await _reconcileCompletedColumns({
    params,
    result,
    isXlsx,
    generation,
  });
  await _finishCompletedTranscode({
    params,
    result,
    displayName,
    generation,
    isXlsx,
    owner,
    currentRow,
    changedCount,
  });
}
