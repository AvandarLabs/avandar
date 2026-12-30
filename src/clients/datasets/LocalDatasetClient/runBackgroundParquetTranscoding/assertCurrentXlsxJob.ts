import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * Throws when a workbook import generation is no longer current.
 *
 * Called by `runBackgroundParquetTranscoding` and
 * `completeBackgroundParquetTranscode`.
 */
export function assertCurrentXlsxJob({
  isXlsx,
  datasetId,
  generation,
}: {
  isXlsx: boolean;
  datasetId: Dataset.Id;
  generation: number;
}): void {
  if (
    isXlsx &&
    ImportJobsManager.getJob(datasetId)?.generation !== generation
  ) {
    throw new Error("Workbook import was discarded");
  }
}
