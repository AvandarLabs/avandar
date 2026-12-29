import { requiresOriginalFileRetention } from "$/models/datasets/DatasetSource/DatasetSource";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { getDatasetSourceTypeFromSourceFileType } from "@/models/LocalDataset/getDatasetSourceTypeFromSourceFileType/getDatasetSourceTypeFromSourceFileType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  LocalDatasetCsvParseOptions,
  LocalDatasetPdfParseOptions,
  LocalDatasetSourceFileType,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";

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
};

/**
 * Drop source-bytes entries (oldest first by `lastSourceAccessedAt`) until
 * the running total + `reservedBytes` is under
 * `SOURCE_CACHE_TOTAL_MAX_BYTES`. Pinned rows count toward the budget but are
 * never eviction candidates.
 */
export async function evictSourceCache(reservedBytes: number): Promise<void> {
  const rows = (await AvaDexie.DB.LocalDataset.toArray()).filter((row) => {
    return row.sourceBytes !== undefined;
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

async function _maybeCacheSourceBytes(
  options: Readonly<{ file: File; mustRetain: boolean }>,
): Promise<Blob | undefined> {
  const { file } = options;
  if (!options.mustRetain && file.size > SOURCE_CACHE_PER_FILE_MAX_BYTES) {
    return undefined;
  }
  await evictSourceCache(file.size);
  return file;
}

/** Writes a `parsing` LocalDataset row, pinning source bytes when required. */
export async function putParsingDataset(
  options: Readonly<PutParsingDatasetOptions>,
): Promise<void> {
  // Derived, never hardcoded: the pin means "these bytes are the retained
  // original", which is a property of the source type alone.
  const isSourcePinned = requiresOriginalFileRetention(
    getDatasetSourceTypeFromSourceFileType(options.sourceFileType),
  );
  const cachedBytes = await _maybeCacheSourceBytes({
    file: options.file,
    mustRetain: isSourcePinned,
  });
  await AvaDexie.DB.LocalDataset.put({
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
}

/**
 * Discards a dataset's locally-materialized data so the next read
 * re-materializes it, preserving retained original bytes on pinned rows.
 */
export async function dropLocalDatasetData(
  datasetId: Dataset.Id,
): Promise<{ retainedOriginal: boolean }> {
  const row = await AvaDexie.DB.LocalDataset.get(datasetId);

  if (row?.isSourcePinned && row.sourceBytes) {
    await AvaDexie.DB.LocalDataset.update(datasetId, {
      parquetData: undefined,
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
