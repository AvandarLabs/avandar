import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import {
  readOwnedWorkbook,
  updateOwnedWorkbook,
} from "./localDatasetSourceCache";
import { reconcileImportedColumns } from "./reconcileImportedColumns";
import { finishSuccessfulJob, recordTranscodeFailure } from "./settleImportJob";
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
      owner: string;
      prepare?: () => Promise<{
        prepared?: PreparedXlsx;
        savedColumns?: readonly DatasetColumn.T[];
      }>;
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

type RunBackgroundParquetTranscodingParams = {
  datasetId: DatasetId;
  workspaceId: Workspace.Id;
  userId: UserId;
  displayName?: string;
  source: BackgroundTranscodeSource;
  lease?: DatasetDuckDbLease;
  signal?: AbortSignal;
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
            ({ column_name, column_type }) => {
              return { column_name, column_type };
            },
          ),
        }
      : {}),
  };
  return owner
    ? updateOwnedWorkbook({ datasetId, owner, update, signal })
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
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  const currentRow = owner
    ? await readOwnedWorkbook({ datasetId, owner })
    : await AvaDexie.DB.LocalDataset.get(datasetId);
  params.signal?.throwIfAborted();
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  await _publishIfResync({ params, result, lease });
  if (owner) {
    await readOwnedWorkbook({ datasetId, owner });
  }
  params.signal?.throwIfAborted();
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  const { changedCount } = await reconcileImportedColumns({
    datasetId,
    transcodeColumns: result.columns,
  });
  params.signal?.throwIfAborted();
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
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
  _assertCurrentXlsxJob({ isXlsx, datasetId, generation });
  finishSuccessfulJob({ datasetId, generation, displayName, changedCount });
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
  DatasetDuckDbCoordinator.markDatasetDuckDbTableInvalid(datasetId);
  try {
    await DuckDbClient.dropTableViewAndFile({
      tableOrViewName: datasetId,
      datasetDuckDbLease: lease,
    });
  } catch {
    // Preserve the first error.
  }
  QueryableRelationColumns.forget(datasetId);
}
async function _resolveSource({
  params,
  generation,
}: {
  params: RunBackgroundParquetTranscodingParams;
  generation: number;
}): Promise<BackgroundTranscodeSource> {
  const { datasetId, source } = params;
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  const update = {
    parseStatus: "parsing" as const,
    parseStartedAt: Date.now(),
    parseFailedReason: undefined,
  };
  params.signal?.throwIfAborted();
  _assertCurrentXlsxJob({ isXlsx: !!owner, datasetId, generation });
  if (owner) {
    await updateOwnedWorkbook({ datasetId, owner, update });
  } else {
    await AvaDexie.DB.LocalDataset.update(datasetId, update);
  }
  const resolved =
    source.kind === "xlsx" && source.prepare
      ? { ...source, ...(await source.prepare()) }
      : source;
  if (owner) {
    await readOwnedWorkbook({ datasetId, owner });
  }
  params.signal?.throwIfAborted();
  _assertCurrentXlsxJob({ isXlsx: !!owner, datasetId, generation });
  return resolved;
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
  const { datasetId, source } = params;
  const displayName = params.displayName ?? source.file.name;
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  let touchedView = false;
  try {
    const resolved = await _resolveSource({ params, generation });
    touchedView = true;
    const result = await _loadSourceIntoDuckDb({
      datasetId,
      source: resolved,
      lease,
    });
    await _completeTranscode({
      params: { ...params, source: resolved },
      result,
      displayName,
      generation,
      lease,
    });
    return result;
  } catch (err) {
    if (owner && touchedView) {
      // This tab's lease spans the registration and its disposal. A remote
      // owner change cannot replace the DuckDB view in this tab.
      await _discardXlsxView({ datasetId, lease });
    }
    throw err;
  }
}

/** Runs a transcode and publishes only the current durable source owner. */
export async function runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId, source } = params;
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  // Callers already holding the lease reserve the owner before starting.
  // A direct queued attempt must first establish it still owns the input.
  if (owner && !params.lease) {
    await readOwnedWorkbook({ datasetId, owner });
  }
  const generation = ImportJobsManager.startJob({
    datasetId,
    sourceFileSize: source.file.size,
  });
  try {
    if (owner) {
      const { runCoordinatedDatasetDuckDbOperation } = DatasetDuckDbCoordinator;
      return await runCoordinatedDatasetDuckDbOperation({
        datasetIds: [datasetId],
        lease: params.lease,
        operation: (lease) => {
          return _performTranscode({ params, generation, lease });
        },
      });
    }
    return await _performTranscode({ params, generation });
  } catch (err) {
    await recordTranscodeFailure({
      datasetId,
      generation,
      owner,
      err,
      displayName: params.displayName ?? source.file.name,
    });
    throw err;
  }
}
