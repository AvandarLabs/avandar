import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** World-readable snapshot bucket, named for a Supabase workaround. */
const PUBLIC_BUCKET_NAME = "published" as const;

/** Private snapshot bucket for workspace-only data pages. */
const PRIVATE_BUCKET_NAME = "published-private" as const;

/** Reserved revision identifying snapshots stored before generation folders. */
const LEGACY_SNAPSHOT_REVISION =
  "00000000-0000-0000-0000-000000000000" as const;

/** Data page visibilities with snapshots. Draft data pages have none. */
export type PublishedVisibility = Exclude<DataPage.Visibility, "draft">;

/** The bucket names used for public and workspace-only snapshots. */
export type SnapshotBucketName =
  | typeof PUBLIC_BUCKET_NAME
  | typeof PRIVATE_BUCKET_NAME;

const BUCKET_BY_VISIBILITY = {
  public: PUBLIC_BUCKET_NAME,
  workspace: PRIVATE_BUCKET_NAME,
} as const satisfies Record<PublishedVisibility, SnapshotBucketName>;

/** Gets the snapshot bucket for a data page visibility. */
function _getSnapshotBucketNameFromVisibility(
  visibility: PublishedVisibility,
): SnapshotBucketName {
  return BUCKET_BY_VISIBILITY[visibility];
}

/** Gets the bucket to clear during a transition to a data page visibility. */
function _getOtherSnapshotBucketNameFromVisibility(
  visibility: PublishedVisibility,
): SnapshotBucketName {
  return visibility === "public" ? PRIVATE_BUCKET_NAME : PUBLIC_BUCKET_NAME;
}

/**
 * Gets the object storage path for a published dataset parquet file.
 *
 * @param options The path options.
 * @param options.dataPageId The data page ID that owns this published copy.
 * @param options.snapshotRevision The immutable snapshot generation UUID.
 * @param options.datasetId The dataset ID.
 */
function _getPublicDatasetParquetStoragePath(
  options: Readonly<{
    dataPageId: DataPage.Id;
    snapshotRevision: string;
    datasetId: Dataset.Id;
  }>,
): string {
  const { dataPageId, snapshotRevision, datasetId } = options;

  if (snapshotRevision === LEGACY_SNAPSHOT_REVISION) {
    return `data-pages/${dataPageId}/datasets/${datasetId}.parquet`;
  }

  return `data-pages/${dataPageId}/revisions/${snapshotRevision}/datasets/${datasetId}.parquet`;
}

/** Gets the folder holding one snapshot generation's map snapshots. */
function _getPublicMapSnapshotFolder(
  options: Readonly<{ dataPageId: DataPage.Id; snapshotRevision: string }>,
): string {
  return `data-pages/${options.dataPageId}/revisions/${options.snapshotRevision}/maps`;
}

/**
 * Gets the object storage path for a published map snapshot. Maps were never
 * published before revision folders existed, so there is no legacy form.
 */
function _getPublicMapSnapshotStoragePath(
  options: Readonly<{
    dataPageId: DataPage.Id;
    snapshotRevision: string;
    mapId: AvaMap.Id;
  }>,
): string {
  return `${_getPublicMapSnapshotFolder(options)}/${options.mapId}.json`;
}

/** Gets the folder holding one snapshot generation's pictures. */
function _getPublicPictureFolder(
  options: Readonly<{ dataPageId: DataPage.Id; snapshotRevision: string }>,
): string {
  return `data-pages/${options.dataPageId}/revisions/${options.snapshotRevision}/pictures`;
}

/** Gets the object storage path for a published picture. */
function _getPublicPictureStoragePath(
  options: Readonly<{
    dataPageId: DataPage.Id;
    snapshotRevision: string;
    fileId: string;
  }>,
): string {
  return `${_getPublicPictureFolder(options)}/${options.fileId}`;
}

/** Storage constants and path helpers for immutable data page snapshots. */
export const SnapshotStorageUtils = {
  /** Reserved revision for snapshots stored before generation folders. */
  LEGACY_SNAPSHOT_REVISION,
  /** Private snapshot bucket for workspace-only data pages. */
  PRIVATE_BUCKET_NAME,
  /** World-readable snapshot bucket, named for a Supabase workaround. */
  PUBLIC_BUCKET_NAME,
  /** Gets the bucket cleared when a data page changes visibility. */
  getOtherSnapshotBucketNameFromVisibility:
    _getOtherSnapshotBucketNameFromVisibility,
  /** Gets the snapshot bucket for a data page visibility. */
  getSnapshotBucketNameFromVisibility: _getSnapshotBucketNameFromVisibility,
  /** Gets the object path for a published dataset parquet file. */
  getPublicDatasetParquetStoragePath: _getPublicDatasetParquetStoragePath,
  /** Gets the folder holding one generation's map snapshots. */
  getPublicMapSnapshotFolder: _getPublicMapSnapshotFolder,
  /** Gets the object path for a published map snapshot. */
  getPublicMapSnapshotStoragePath: _getPublicMapSnapshotStoragePath,
  /** Gets the folder holding one generation's pictures. */
  getPublicPictureFolder: _getPublicPictureFolder,
  /** Gets the object path for a published picture. */
  getPublicPictureStoragePath: _getPublicPictureStoragePath,
};
