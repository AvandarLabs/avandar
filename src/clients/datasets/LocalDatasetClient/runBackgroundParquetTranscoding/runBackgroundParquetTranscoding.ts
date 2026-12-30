import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { LocalDatasetSourceCache } from "../LocalDatasetSourceCache";
import { SettleImportJob } from "../SettleImportJob";
import { assertCurrentXlsxJob } from "./assertCurrentXlsxJob";
import { completeBackgroundParquetTranscode } from "./completeBackgroundParquetTranscode";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  BackgroundTranscodeSource,
  RunBackgroundParquetTranscodingParams,
} from "./runBackgroundParquetTranscoding.types";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";

export type {
  BackgroundTranscodeSource,
  RunBackgroundParquetTranscodingParams,
} from "./runBackgroundParquetTranscoding.types";

function _loadSourceIntoDuckDb({
  datasetId,
  source,
  lease,
  signal,
}: {
  datasetId: Dataset.Id;
  source: BackgroundTranscodeSource;
  lease?: DatasetDuckDbLease;
  signal?: AbortSignal;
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
    ...(signal ? { signal } : {}),
  });
}

async function _discardXlsxView({
  datasetId,
  lease,
}: {
  datasetId: Dataset.Id;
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

async function _buildTranscodeSource({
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
  assertCurrentXlsxJob({ isXlsx: !!owner, datasetId, generation });
  if (owner) {
    await LocalDatasetSourceCache.updateOwnedWorkbook({
      datasetId,
      owner,
      update,
    });
  } else {
    await AvaDexie.DB.LocalDataset.update(datasetId, update);
  }
  const resolved =
    source.kind === "xlsx" && source.prepare
      ? { ...source, ...(await source.prepare()) }
      : source;
  if (owner) {
    await LocalDatasetSourceCache.readOwnedWorkbook({ datasetId, owner });
  }
  params.signal?.throwIfAborted();
  assertCurrentXlsxJob({ isXlsx: !!owner, datasetId, generation });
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
    const resolved = await _buildTranscodeSource({ params, generation });
    touchedView = true;
    const result = await _loadSourceIntoDuckDb({
      datasetId,
      source: resolved,
      lease,
      signal: params.signal,
    });
    await completeBackgroundParquetTranscode({
      params: { ...params, source: resolved },
      result,
      displayName,
      generation,
      lease,
    });
    return result;
  } catch (error) {
    if (owner && touchedView) {
      // This tab's lease spans the registration and its disposal. A remote
      // owner change cannot replace the DuckDB view in this tab.
      await _discardXlsxView({ datasetId, lease });
    }
    throw error;
  }
}

/**
 * Runs a background parquet transcode and publishes only the current durable
 * source owner.
 *
 * Called by `localDatasetMutations`, `StartXlsxImport`, and `resumeXlsxImport`.
 */
export async function runBackgroundParquetTranscoding(
  params: RunBackgroundParquetTranscodingParams,
): Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult> {
  const { datasetId, source } = params;
  const owner = source.kind === "xlsx" ? source.owner : undefined;
  // Callers already holding the lease reserve the owner before starting.
  // A direct queued attempt must first establish it still owns the input.
  if (owner && !params.lease) {
    await LocalDatasetSourceCache.readOwnedWorkbook({ datasetId, owner });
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
  } catch (error) {
    await SettleImportJob.recordTranscodeFailure({
      datasetId,
      generation,
      owner,
      error,
      displayName: params.displayName ?? source.file.name,
      isShownByCaller: params.isShownByCaller,
      isCancelled: params.signal?.aborted,
    });
    throw error;
  }
}
