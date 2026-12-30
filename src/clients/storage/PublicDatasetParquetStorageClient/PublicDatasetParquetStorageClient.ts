import { MIMEType, prop } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import { PublicMapSnapshotStorageClient } from "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { SnapshotBucketName } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";

type CollectDatasetIdsOptions = {
  bucket: SnapshotBucketName;
  collectedDatasetIds: Dataset.Id[];
  folderPath: string;
  offset: number;
  pageSize: number;
};

type SnapshotDatasetOptions = {
  bucket: SnapshotBucketName;
  dataPageId: DataPage.Id;
  snapshotRevision: string;
  datasetId: Dataset.Id;
};

type UploadDatasetOptions = SnapshotDatasetOptions & { parquetBlob: Blob };
type DownloadDatasetOptions = SnapshotDatasetOptions & {
  throwIfNotFound?: boolean;
};
type DeleteDatasetsOptions = Omit<SnapshotDatasetOptions, "datasetId"> & {
  datasetIds: readonly Dataset.Id[];
  assertCanDelete?: () => Promise<void>;
};
type ReconcileDatasetsOptions = Omit<DeleteDatasetsOptions, "assertCanDelete">;
type DeleteSnapshotGenerationOptions = Omit<
  DeleteDatasetsOptions,
  "datasetIds"
>;

/** Gets the folder containing a data page's immutable generations. */
function _getDataPageRevisionsFolder(dataPageId: DataPage.Id): string {
  return `data-pages/${dataPageId}/revisions`;
}

/** Gets the snapshot generation folder containing a data page's datasets. */
function _getDataPageDatasetsFolder(
  options: Readonly<{
    dataPageId: DataPage.Id;
    snapshotRevision: string;
  }>,
): string {
  const { dataPageId, snapshotRevision } = options;

  if (snapshotRevision === SnapshotStorageUtils.LEGACY_SNAPSHOT_REVISION) {
    return `data-pages/${dataPageId}/datasets`;
  }

  return `${_getDataPageRevisionsFolder(dataPageId)}/${snapshotRevision}/datasets`;
}

/** Uploads a published dataset Parquet blob to a snapshot bucket. */
async function _uploadDataset(
  options: Readonly<UploadDatasetOptions>,
): Promise<void> {
  const { bucket, dataPageId, snapshotRevision, datasetId, parquetBlob } =
    options;

  const objectPath = SnapshotStorageUtils.getPublicDatasetParquetStoragePath({
    dataPageId,
    snapshotRevision,
    datasetId,
  });

  const { error } = await AvaSupabase.db()
    .storage.from(bucket)
    .upload(objectPath, parquetBlob, {
      contentType: MIMEType.APPLICATION_PARQUET,
      upsert: true,
    });

  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Downloads a published dataset's Parquet file from a snapshot bucket.
 *
 * @param options The options for downloading the dataset's Parquet file.
 * @param options.bucket Which snapshot bucket to read from.
 * @param options.dataPageId The data page ID that owns this published copy.
 * @param options.snapshotRevision The committed snapshot generation UUID.
 * @param options.datasetId The ID of the dataset to download the Parquet file
 * for.
 * @param options.throwIfNotFound Whether to throw an error if the Parquet file
 * is not found. If false, the function will return undefined if the Parquet
 * file is not found. Defaults to false (does not throw error).
 */
async function _downloadDataset(
  options: Readonly<DownloadDatasetOptions & { throwIfNotFound?: false }>,
): Promise<Blob | undefined>;
async function _downloadDataset(
  options: Readonly<DownloadDatasetOptions & { throwIfNotFound: true }>,
): Promise<Blob>;
async function _downloadDataset({
  bucket,
  dataPageId,
  snapshotRevision,
  datasetId,
  throwIfNotFound = false,
}: Readonly<DownloadDatasetOptions>): Promise<Blob | undefined> {
  const objectPath = SnapshotStorageUtils.getPublicDatasetParquetStoragePath({
    dataPageId,
    snapshotRevision,
    datasetId,
  });

  const { data: parquetBlob, error: downloadError } = await AvaSupabase.db()
    .storage.from(bucket)
    .download(objectPath);

  if (!downloadError && parquetBlob) {
    return parquetBlob;
  }

  if (throwIfNotFound) {
    const message: string = downloadError?.message ?? "Unknown download error";
    throw new Error(
      [
        "Published parquet download failed.",
        `Bucket: ${bucket}.`,
        `Path: ${objectPath}.`,
        `Error: ${message}.`,
      ].join(" "),
    );
  }

  return undefined;
}

async function _collectDatasetIdsFromOffset(
  options: Readonly<CollectDatasetIdsOptions>,
): Promise<Dataset.Id[]> {
  const { bucket, collectedDatasetIds, folderPath, offset, pageSize } = options;
  const { data, error } = await AvaSupabase.db()
    .storage.from(bucket)
    .list(folderPath, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
  if (error) {
    throw new Error(error.message);
  }
  if (!data || data.length === 0) {
    return collectedDatasetIds;
  }
  const pageIds = data
    .filter((file) => {
      return file.name.endsWith(".parquet");
    })
    .map((file) => {
      return file.name.slice(0, -".parquet".length);
    }) as Dataset.Id[];
  const allDatasetIds = collectedDatasetIds.concat(pageIds);
  return data.length < pageSize
    ? allDatasetIds
    : _collectDatasetIdsFromOffset({
        ...options,
        offset: offset + pageSize,
        collectedDatasetIds: allDatasetIds,
      });
}

/**
 * Lists dataset IDs that have a published Parquet object under the data page's
 * generation prefix in the given bucket.
 *
 * @param options.bucket Which snapshot bucket to list.
 * @param options.dataPageId The data page whose published datasets to list.
 * @param options.snapshotRevision The snapshot generation to list.
 */
async function _listDatasetIdsForDataPage(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dataPageId: DataPage.Id;
    snapshotRevision: string;
  }>,
): Promise<Dataset.Id[]> {
  const { bucket, dataPageId, snapshotRevision } = options;
  const folderPath = _getDataPageDatasetsFolder({
    dataPageId,
    snapshotRevision,
  });

  // TODO(jpsyx): we are limiting to 1000 datasets per data page for now, but
  // when we switch to data cubes and dice we may need to change to something
  // more dynamic
  const pageSize = 1000;

  return _collectDatasetIdsFromOffset({
    bucket,
    collectedDatasetIds: [],
    folderPath,
    offset: 0,
    pageSize,
  });
}

async function _deleteDatasets(
  options: Readonly<DeleteDatasetsOptions>,
): Promise<void> {
  const { assertCanDelete, bucket, dataPageId, snapshotRevision, datasetIds } =
    options;

  if (datasetIds.length === 0) {
    return;
  }

  const objectPaths = datasetIds.map((datasetId) => {
    return SnapshotStorageUtils.getPublicDatasetParquetStoragePath({
      dataPageId,
      snapshotRevision,
      datasetId,
    });
  });
  await assertCanDelete?.();
  const { data: removedObjects, error } = await AvaSupabase.db()
    .storage.from(bucket)
    .remove(objectPaths);

  if (error) {
    throw new Error(
      `Failed to clear snapshots from ${bucket} for dashboard ${dataPageId}: ${error.message}`,
    );
  }

  const removedObjectNames = new Set(removedObjects?.map(prop("name")) ?? []);
  const missingObjectPaths = objectPaths.filter((objectPath) => {
    return !removedObjectNames.has(objectPath);
  });
  if (missingObjectPaths.length > 0) {
    throw new Error(
      `Failed to clear snapshots from ${bucket} for dashboard ${dataPageId}: removed ${removedObjectNames.size} of ${objectPaths.length} requested objects.`,
    );
  }
}

/** Removes snapshots that are absent from the data page's current config. */
async function _reconcileDatasetsForDataPage(
  options: Readonly<ReconcileDatasetsOptions>,
): Promise<void> {
  const { bucket, dataPageId, snapshotRevision, datasetIds } = options;
  const expectedDatasetIds = new Set(datasetIds);
  const storedDatasetIds = await _listDatasetIdsForDataPage({
    bucket,
    dataPageId,
    snapshotRevision,
  });
  const obsoleteDatasetIds = storedDatasetIds.filter((datasetId) => {
    return !expectedDatasetIds.has(datasetId);
  });

  await _deleteDatasets({
    bucket,
    dataPageId,
    snapshotRevision,
    datasetIds: obsoleteDatasetIds,
  });
}

async function _listSnapshotRevisions(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dataPageId: DataPage.Id;
  }>,
): Promise<string[]> {
  const { bucket, dataPageId } = options;
  const pageSize = 1000;
  const collectFromOffset = async (
    pagination: Readonly<{
      offset: number;
      collectedRevisions: string[];
    }>,
  ): Promise<string[]> => {
    const { offset, collectedRevisions } = pagination;
    const { data, error } = await AvaSupabase.db()
      .storage.from(bucket)
      .list(_getDataPageRevisionsFolder(dataPageId), {
        limit: pageSize,
        offset,
        sortBy: { column: "name", order: "asc" },
      });

    if (error) {
      throw new Error(error.message);
    }
    const pageRevisions = data?.map(prop("name")) ?? [];
    const allRevisions = collectedRevisions.concat(pageRevisions);
    if (pageRevisions.length < pageSize) {
      return allRevisions;
    }
    return collectFromOffset({
      offset: offset + pageSize,
      collectedRevisions: allRevisions,
    });
  };

  const versionedRevisions = await collectFromOffset({
    offset: 0,
    collectedRevisions: [],
  });

  return [SnapshotStorageUtils.LEGACY_SNAPSHOT_REVISION, ...versionedRevisions];
}

/** Removes one immutable snapshot generation: its datasets and its maps. */
async function _deleteSnapshotGeneration(
  options: Readonly<DeleteSnapshotGenerationOptions>,
): Promise<void> {
  const datasetIds = await _listDatasetIdsForDataPage(options);
  await _deleteDatasets({ ...options, datasetIds });
  await PublicMapSnapshotStorageClient.deleteMapSnapshotsForGeneration(options);
}

/** Removes every snapshot object for a data page from one bucket. */
async function _deleteDatasetsForDataPage(
  options: Readonly<{
    bucket: SnapshotBucketName;
    dataPageId: DataPage.Id;
    assertCanDelete: () => Promise<void>;
  }>,
): Promise<void> {
  const { assertCanDelete, bucket, dataPageId } = options;
  const revisions = await _listSnapshotRevisions({ bucket, dataPageId });
  for (const snapshotRevision of revisions) {
    // Generations are deleted one at a time: every `_deleteSnapshotGeneration`
    // re-checks the caller's transition claim through `assertCanDelete` and
    // advances it, so concurrent deletes would fence each other out.
    // react-doctor-disable-next-line
    await _deleteSnapshotGeneration({
      assertCanDelete,
      bucket,
      dataPageId,
      snapshotRevision,
    });
  }
}

/** Manages published dataset snapshot objects in explicit buckets. */
export const PublicDatasetParquetStorageClient = {
  /** Uploads a published dataset Parquet blob to a snapshot bucket. */
  uploadDataset: _uploadDataset,

  /** Downloads a published dataset Parquet blob from a snapshot bucket. */
  downloadDataset: _downloadDataset,

  /** Lists published dataset IDs for a data page in a snapshot bucket. */
  listDatasetIdsForDataPage: _listDatasetIdsForDataPage,

  /** Removes target-bucket snapshots absent from the current data page. */
  reconcileDatasetsForDataPage: _reconcileDatasetsForDataPage,

  /** Removes one immutable snapshot generation. */
  deleteSnapshotGeneration: _deleteSnapshotGeneration,

  /** Removes a data page's published dataset snapshots from one bucket. */
  deleteDatasetsForDataPage: _deleteDatasetsForDataPage,
};
