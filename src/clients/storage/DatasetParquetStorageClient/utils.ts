import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Workspaces bucket name available to dataset parquet storage client callers.
 */
export const WORKSPACES_BUCKET_NAME = "workspaces" as const;
/**
 * Direct upload max bytes available to dataset parquet storage client callers.
 */
export const DIRECT_UPLOAD_MAX_BYTES = 6 * 1024 * 1024;

/** Returns dataset parquet storage path. */
export function getDatasetParquetStoragePath(options: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
}): string {
  const { workspaceId, datasetId } = options;

  return `${workspaceId}/datasets/${datasetId}.parquet`;
}
