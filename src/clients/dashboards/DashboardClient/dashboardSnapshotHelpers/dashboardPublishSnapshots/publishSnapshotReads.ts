import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { OpenDataDatasetClient } from "@/clients/datasets/source-datasets/OpenDataDatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { OpenDatasetParquetStorageClient } from "@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Runs a read that ends access to its datasets when it is refused. */
async function _read<Result>({
  datasetIds,
  read,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  read: () => Promise<Result>;
}>): Promise<Result> {
  return await LocationReadScope.runRefusableRead({ datasetIds, read });
}

async function _getOpenData(
  datasetId: Dataset.Id,
): ReturnType<typeof OpenDataDatasetClient.getOne> {
  return await _read({
    datasetIds: [datasetId],
    read: () => {
      return OpenDataDatasetClient.getOne(where("dataset_id", "eq", datasetId));
    },
  });
}

async function _downloadOpenData({
  datasetId,
  catalogListingId,
}: Readonly<
  { datasetId: Dataset.Id } & Parameters<
    typeof OpenDatasetParquetStorageClient.download
  >[0]
>): ReturnType<typeof OpenDatasetParquetStorageClient.download> {
  return await _read({
    datasetIds: [datasetId],
    read: () => {
      return OpenDatasetParquetStorageClient.download({ catalogListingId });
    },
  });
}

async function _getVirtual(
  datasetId: Dataset.Id,
): ReturnType<typeof VirtualDatasetClient.getOne> {
  return await _read({
    datasetIds: [datasetId],
    read: () => {
      return VirtualDatasetClient.getOne(where("dataset_id", "eq", datasetId));
    },
  });
}

async function _downloadStoredDataset({
  datasetId,
  workspaceId,
}: Readonly<{
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
}>): Promise<Blob> {
  return await _read({
    datasetIds: [datasetId],
    read: () => {
      return DatasetParquetStorageClient.downloadDataset({
        workspaceId,
        datasetId,
        throwIfNotFound: true,
      });
    },
  });
}

async function _getDatasets({
  datasetIds,
  workspaceId,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  workspaceId: Workspace.Id;
}>): ReturnType<typeof DatasetClient.getAll> {
  return await _read({
    datasetIds,
    read: () => {
      return DatasetClient.getAll({
        where: {
          id: { in: [...datasetIds] },
          workspace_id: { eq: workspaceId },
        },
      });
    },
  });
}

async function _getColumns({
  datasetIds,
  workspaceId,
}: Readonly<{
  datasetIds: readonly Dataset.Id[];
  workspaceId: Workspace.Id;
}>): ReturnType<typeof DatasetColumnClient.getAll> {
  return await _read({
    datasetIds,
    read: () => {
      return DatasetColumnClient.getAll({
        where: {
          dataset_id: { in: [...datasetIds] },
          workspace_id: { eq: workspaceId },
        },
      });
    },
  });
}

/** The reads a publish makes that end access when they are refused. */
export const PublishReads = {
  /** Reads the catalog entry behind an open data dataset. */
  getOpenData: _getOpenData,
  /** Downloads the parquet of one open data catalog listing. */
  downloadOpenData: _downloadOpenData,
  /** Reads the saved query behind a virtual dataset. */
  getVirtual: _getVirtual,
  /** Downloads the stored upload parquet of one dataset. */
  downloadStoredDataset: _downloadStoredDataset,
  /** Reads the charted datasets that belong to the workspace. */
  getDatasets: _getDatasets,
  /** Reads the columns of the published datasets. */
  getColumns: _getColumns,
};
