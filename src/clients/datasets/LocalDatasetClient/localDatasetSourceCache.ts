import { requiresOriginalFileRetention } from "$/models/datasets/DatasetSource/DatasetSource";
import { getDatasetSourceTypeFromSourceFileType } from "@/models/LocalDataset/getDatasetSourceTypeFromSourceFileType/getDatasetSourceTypeFromSourceFileType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  LocalDatasetCsvParseOptions,
  LocalDatasetModel,
  LocalDatasetPdfParseOptions,
  LocalDatasetSourceFileType,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";
import type { LocalRecords } from "@avandar/sync";

/** Per-file ceiling for the unpinned source-bytes resume cache. */
const SOURCE_CACHE_PER_FILE_MAX_BYTES = 200 * 1024 * 1024;

/** Cumulative cap across the `sourceBytes` of one person's rows. */
const SOURCE_CACHE_TOTAL_MAX_BYTES = 1024 * 1024 * 1024;

/** The rows that `LocalDatasetClient` hands to its own operations. */
export type LocalDatasetRecords = LocalRecords<LocalDatasetModel>;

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
 * Drop the signed-in person's source-bytes entries (oldest first by
 * `lastSourceAccessedAt`) until the running total + `reservedBytes` is under
 * `SOURCE_CACHE_TOTAL_MAX_BYTES`. Pinned rows count toward the budget but are
 * never eviction candidates.
 */
export async function evictSourceCache(
  options: Readonly<{ records: LocalDatasetRecords; reservedBytes: number }>,
): Promise<void> {
  const { records, reservedBytes } = options;
  const rows = (await records.list()).filter((row) => {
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
    await records.update({
      id: victim.datasetId,
      data: {
        sourceBytes: undefined,
        sourceFileName: undefined,
        sourceFileType: undefined,
        lastSourceAccessedAt: undefined,
      },
    });
    total -= freed;
  }
}

async function _maybeCacheSourceBytes(
  options: Readonly<{
    records: LocalDatasetRecords;
    file: File;
    mustRetain: boolean;
  }>,
): Promise<Blob | undefined> {
  const { file } = options;
  if (!options.mustRetain && file.size > SOURCE_CACHE_PER_FILE_MAX_BYTES) {
    return undefined;
  }
  await evictSourceCache({
    records: options.records,
    reservedBytes: file.size,
  });
  return file;
}

/** Writes a `parsing` LocalDataset row, pinning source bytes when required. */
export async function putParsingDataset(
  options: Readonly<
    PutParsingDatasetOptions & { records: LocalDatasetRecords }
  >,
): Promise<void> {
  const { records } = options;
  // Derived, never hardcoded: the pin means "these bytes are the retained
  // original", which is a property of the source type alone.
  const isSourcePinned = requiresOriginalFileRetention(
    getDatasetSourceTypeFromSourceFileType(options.sourceFileType),
  );
  const cachedBytes = await _maybeCacheSourceBytes({
    records,
    file: options.file,
    mustRetain: isSourcePinned,
  });
  await records.write({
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
  options: Readonly<{ records: LocalDatasetRecords; datasetId: Dataset.Id }>,
): Promise<{ retainedOriginal: boolean }> {
  const { records, datasetId } = options;
  const row = await records.read(datasetId);

  if (row?.isSourcePinned && row.sourceBytes) {
    await records.update({
      id: datasetId,
      data: {
        parquetData: undefined,
        // Back to "needs materializing". `parseStatus === "ready"` with no
        // parquet would advertise queryable data that isn't there.
        parseStatus: "parsing",
        parseStartedAt: Date.now(),
        parseFailedReason: undefined,
      },
    });
    return { retainedOriginal: true };
  }

  await records.remove(datasetId);
  return { retainedOriginal: false };
}
