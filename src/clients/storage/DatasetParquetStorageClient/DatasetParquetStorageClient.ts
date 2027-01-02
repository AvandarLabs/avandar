import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { startDatasetUpload } from "@/clients/storage/DatasetParquetStorageClient/startDatasetUpload";
import {
  getDatasetParquetStoragePath,
  WORKSPACES_BUCKET_NAME,
} from "@/clients/storage/DatasetParquetStorageClient/utils";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Deletes all Parquet files for a dataset from object storage.
 *
 * @param options The options for deleting the dataset's Parquet files.
 * @param options.workspaceId The ID of the workspace the dataset belongs to.
 * @param options.datasetId The ID of the dataset to delete the Parquet files
 * for.
 */
async function deleteDataset(options: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
}): Promise<void> {
  const { workspaceId, datasetId } = options;

  const objectPath = getDatasetParquetStoragePath({
    workspaceId,
    datasetId,
  });

  const { error } = await AvaSupabase.db()
    .storage.from(WORKSPACES_BUCKET_NAME)
    .remove([objectPath]);

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * The HTTP status a failed download stands for. The storage service answers
 * most failures with HTTP 400 and names the real status in `statusCode`.
 */
function _getDownloadStatus(
  error: Readonly<{ status?: number; statusCode?: string }>,
): number | undefined {
  const namedStatus = Number(error.statusCode);
  return Number.isInteger(namedStatus) && namedStatus > 0
    ? namedStatus
    : error.status;
}

/**
 * Downloads a dataset's Parquet file from object storage.
 * @param options The options for downloading the dataset's Parquet file.
 * @param options.workspaceId The ID of the workspace the dataset belongs to.
 * @param options.datasetId The ID of the dataset to download the Parquet file
 * for.
 * @param options.throwIfNotFound Whether to throw an error if the Parquet file
 * is not found. If false, the function will return undefined if the Parquet
 * file is not found. Defaults to false (does not throw error). The thrown
 * error carries the HTTP status of the failure.
 * @returns
 */
async function downloadDataset(options: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
  throwIfNotFound?: false | undefined;
}): Promise<Blob | undefined>;
async function downloadDataset(options: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
  throwIfNotFound: true;
}): Promise<Blob>;
async function downloadDataset({
  workspaceId,
  datasetId,
  throwIfNotFound = false,
}: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
  throwIfNotFound?: boolean;
}): Promise<Blob | undefined> {
  const objectPath = `${workspaceId}/datasets/${datasetId}.parquet`;
  const { data: parquetBlob, error } = await AvaSupabase.db()
    .storage.from("workspaces")
    .download(objectPath);

  if (error) {
    if (throwIfNotFound) {
      throw Object.assign(new Error(error.message), {
        status: _getDownloadStatus(error),
      });
    }
    return undefined;
  }

  if (!parquetBlob) {
    if (throwIfNotFound) {
      throw new Error("Parquet blob download returned empty data");
    }
    return undefined;
  }
  return parquetBlob;
}

/** Shared dataset parquet storage client configuration. */
export const DatasetParquetStorageClient = {
  /** Starts dataset upload. */
  startDatasetUpload,
  /** Deletes dataset. */
  deleteDataset,
  /** Downloads dataset. */
  downloadDataset,
};
