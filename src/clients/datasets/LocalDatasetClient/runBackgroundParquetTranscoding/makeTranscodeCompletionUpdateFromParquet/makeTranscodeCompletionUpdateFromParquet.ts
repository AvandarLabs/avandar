import type { LocalDataset } from "@/models/LocalDataset/LocalDataset.types";

/**
 * Builds the Dexie update applied once the parquet transcode succeeds.
 *
 * For a pinned row (a retained original, e.g. a PDF) `sourceBytes` must be
 * left untouched. For an unpinned row `sourceBytes` was only a resume cache,
 * so it is cleared once parquet has landed.
 *
 * Called only by `completeBackgroundParquetTranscode`.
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
