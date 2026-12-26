import { Dexie } from "dexie";
import { uuid } from "$/lib/uuid";
import { requiresOriginalFileRetention } from "$/models/datasets/DatasetSource/DatasetSource";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { getDatasetSourceTypeFromSourceFileType } from "@/models/LocalDataset/getDatasetSourceTypeFromSourceFileType/getDatasetSourceTypeFromSourceFileType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  LocalDataset,
  LocalDatasetCsvParseOptions,
  LocalDatasetPdfParseOptions,
  LocalDatasetSourceFileType,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";
import type { Transaction } from "dexie";

/** Per-file ceiling for the unpinned source-bytes resume cache. */
const SOURCE_CACHE_PER_FILE_MAX_BYTES = 200 * 1024 * 1024;

/** Cumulative cap across every LocalDataset row's `sourceBytes`. */
const SOURCE_CACHE_TOTAL_MAX_BYTES = 1024 * 1024 * 1024;

/** Input options for inserting or overwriting a local parsing dataset row. */
export type PutParsingDatasetOptions = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  userId: User.Id;
  file: File;
  sourceFileType: LocalDatasetSourceFileType;
  parseOptions:
    | LocalDatasetCsvParseOptions
    | LocalDatasetXlsxParseOptions
    | LocalDatasetPdfParseOptions;
  displayName?: string;
  lease?: DatasetDuckDbLease;
  signal?: AbortSignal;
};

/**
 * Drop source-bytes entries (oldest first by `lastSourceAccessedAt`) until
 * the running total + `reservedBytes` is under
 * `SOURCE_CACHE_TOTAL_MAX_BYTES`. Pinned rows count toward the budget but are
 * never eviction candidates.
 */
async function evictSourceCache(reservedBytes: number): Promise<void> {
  return AvaDexie.DB.transaction("rw", AvaDexie.DB.LocalDataset, () => {
    return _evictSourceCache({ reservedBytes });
  });
}

async function _evictSourceCache({
  reservedBytes,
  replacedId,
}: {
  reservedBytes: number;
  replacedId?: Dataset.Id;
}): Promise<void> {
  const rows = (await AvaDexie.DB.LocalDataset.toArray()).filter((row) => {
    return row.sourceBytes !== undefined && row.datasetId !== replacedId;
  });
  let total = rows.reduce((sum, row) => {
    return sum + (row.sourceBytes?.size ?? 0);
  }, 0);

  const evictionCandidates = rows
    .filter((row) => {
      return !row.isSourcePinned;
    })
    .sort((a, b) => {
      return (a.lastSourceAccessedAt ?? 0) - (b.lastSourceAccessedAt ?? 0);
    });

  while (
    total + reservedBytes > SOURCE_CACHE_TOTAL_MAX_BYTES &&
    evictionCandidates.length
  ) {
    const victim = evictionCandidates.shift();
    if (!victim || !victim.sourceBytes) {
      break;
    }
    const freed = victim.sourceBytes.size;
    await AvaDexie.DB.LocalDataset.update(victim.datasetId, {
      sourceBytes: undefined,
      sourceFileName: undefined,
      sourceFileType: undefined,
      lastSourceAccessedAt: undefined,
    });
    total -= freed;
  }
}

async function _abortableSourceTransaction<Result>({
  signal,
  operation,
}: {
  signal?: AbortSignal;
  operation: () => Promise<Result>;
}): Promise<Result> {
  let transaction: Transaction | undefined = undefined;
  const abort = () => {
    try {
      transaction?.abort();
    } catch (error) {
      // IndexedDB may have committed before Dexie's complete event runs.
      // The transaction promise determines whether the write committed.
      if (
        !(error instanceof DOMException && error.name === "InvalidStateError")
      ) {
        throw error;
      }
    }
  };
  signal?.throwIfAborted();
  try {
    return await AvaDexie.DB.transaction(
      "rw",
      AvaDexie.DB.LocalDataset,
      async () => {
        signal?.throwIfAborted();
        const result = await operation();
        signal?.throwIfAborted();
        // While the operation awaits IndexedDB, its checkpoints roll it back.
        // Once it returns, the listener covers the remaining commit window.
        transaction = Dexie.currentTransaction;
        signal?.addEventListener("abort", abort);
        return result;
      },
    );
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", abort);
  }
}

async function _putParsingDataset(
  options: Readonly<PutParsingDatasetOptions>,
): Promise<string> {
  // Derived, never hardcoded: the pin means "these bytes are the retained
  // original", which is a property of the source type alone.
  const isSourcePinned = requiresOriginalFileRetention(
    getDatasetSourceTypeFromSourceFileType(options.sourceFileType),
  );
  const cachedBytes =
    isSourcePinned || options.file.size <= SOURCE_CACHE_PER_FILE_MAX_BYTES
      ? options.file
      : undefined;
  const importOwner = uuid();
  await _abortableSourceTransaction({
    signal: options.signal,
    operation: async () => {
      if (cachedBytes) {
        await _evictSourceCache({
          reservedBytes: cachedBytes.size,
          replacedId: options.datasetId,
        });
      }
      options.signal?.throwIfAborted();
      await AvaDexie.DB.LocalDataset.put({
        importOwner,
        datasetId: options.datasetId,
        workspaceId: options.workspaceId,
        userId: options.userId,
        parquetData: undefined,
        parseStatus: "parsing",
        parseStartedAt: Date.now(),
        parseFailedReason: undefined,
        sourceBytes: cachedBytes,
        sourceFileName: options.file.name,
        sourceFileType: options.sourceFileType,
        sourceFileSize: options.file.size,
        lastSourceAccessedAt: cachedBytes ? Date.now() : undefined,
        isSourcePinned,
        parseOptions: options.parseOptions,
      });
      options.signal?.throwIfAborted();
    },
  });
  return importOwner;
}

/** Reserves a source under the lease and evicts cache transactionally. */
async function putParsingDataset(
  options: Readonly<PutParsingDatasetOptions>,
): Promise<string> {
  return DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [options.datasetId],
    lease: options.lease,
    operation: () => {
      return _putParsingDataset(options);
    },
  });
}

/** Reads only the source owned by this workbook import attempt. */
async function readOwnedWorkbook(options: {
  datasetId: Dataset.Id;
  owner: string;
}): Promise<LocalDataset> {
  const row = await AvaDexie.DB.LocalDataset.get(options.datasetId);
  if (!row || row.importOwner !== options.owner) {
    throw new Error("Workbook import was discarded");
  }
  return row;
}

/** Updates a workbook source only while its durable owner is still current. */
async function updateOwnedWorkbook(options: {
  datasetId: Dataset.Id;
  owner: string;
  update: Partial<LocalDataset>;
  signal?: AbortSignal;
}): Promise<number> {
  return _abortableSourceTransaction({
    signal: options.signal,
    operation: async () => {
      await readOwnedWorkbook(options);
      options.signal?.throwIfAborted();
      return AvaDexie.DB.LocalDataset.update(options.datasetId, options.update);
    },
  });
}

/**
 * Discards a dataset's locally-materialized data so the next read
 * re-materializes it, preserving retained original bytes on pinned rows.
 */
async function dropLocalDatasetData(
  datasetId: Dataset.Id,
): Promise<{ retainedOriginal: boolean }> {
  const row = await AvaDexie.DB.LocalDataset.get(datasetId);

  if (row?.isSourcePinned && row.sourceBytes) {
    await AvaDexie.DB.LocalDataset.update(datasetId, {
      parquetData: undefined,
      importOwner: uuid(),
      xlsxPhysicalColumns: undefined,
      // Back to "needs materializing". `parseStatus === "ready"` with no
      // parquet would advertise queryable data that isn't there.
      parseStatus: "parsing",
      parseStartedAt: Date.now(),
      parseFailedReason: undefined,
    });
    return { retainedOriginal: true };
  }

  await AvaDexie.DB.LocalDataset.delete(datasetId);
  return { retainedOriginal: false };
}

/**
 * Local dataset source-bytes cache, ownership, and drop helpers.
 *
 * Used by `localDatasetMutations`, `StartXlsxImport`,
 * `runBackgroundParquetTranscoding`, `SettleImportJob`, and
 * `LocalDatasetClient`.
 */
export const LocalDatasetSourceCache = {
  /** Drops unpinned source-bytes entries until the cache is under budget. */
  evictSourceCache,

  /** Reserves a source under the lease and evicts cache transactionally. */
  putParsingDataset,

  /** Reads only the source owned by this workbook import attempt. */
  readOwnedWorkbook,

  /** Updates a workbook source only while its durable owner is current. */
  updateOwnedWorkbook,

  /**
   * Discards a dataset's locally-materialized data so the next read
   * re-materializes it.
   */
  dropLocalDatasetData,
};
