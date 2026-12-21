import { where } from "@avandar/utils";
import { match } from "ts-pattern";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { CsvFileDatasetClient } from "@/clients/datasets/source-datasets/CsvFileDatasetClient";
import { PdfFileDatasetClient } from "@/clients/datasets/source-datasets/PdfFileDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

type StoredFileSourceType = "csv_file" | "xlsx_file" | "pdf_file";

/**
 * The Parquet this device made from an uploaded file, if it has finished
 * making it. After a reload the transcode that makes it may still be running,
 * so a running transcode is awaited first.
 */
async function _findLocalParquet({
  datasetId,
  canWait,
}: {
  datasetId: Dataset.Id;
  canWait: boolean;
}): Promise<Blob | undefined> {
  if (ImportJobsManager.getJob(datasetId)?.status === "running") {
    if (!canWait) {
      throw new Error("Workbook import is still processing");
    }
    await ImportJobsManager.waitForCompletion(datasetId);
  }
  const localDataset = await LocalDatasetClient.getById({ id: datasetId });
  return localDataset?.parseStatus === "ready"
    ? localDataset.parquetData
    : undefined;
}

/** Whether an uploaded file's source record says it was never stored. */
async function _isKeptOffline(options: {
  datasetId: Dataset.Id;
  sourceType: StoredFileSourceType;
}): Promise<boolean> {
  const sourceClient = match(options.sourceType)
    .with("csv_file", () => {
      return CsvFileDatasetClient;
    })
    .with("xlsx_file", () => {
      return XlsxFileDatasetClient;
    })
    .with("pdf_file", () => {
      return PdfFileDatasetClient;
    })
    .exhaustive();
  const sourceDatasets = await sourceClient
    .withCache(AvaQueryClient)
    .withEnsureQueryData()
    .getAll(where("dataset_id", "in", [options.datasetId]));
  return sourceDatasets[0]?.isInCloudStorage === false;
}

async function _downloadParquet({
  dataset,
  sourceType,
}: {
  dataset: Readonly<Dataset.T>;
  sourceType: StoredFileSourceType;
}): Promise<Blob> {
  const parquetBlob = await DatasetParquetStorageClient.downloadDataset({
    datasetId: dataset.id,
    workspaceId: dataset.workspaceId,
  });
  if (!parquetBlob) {
    throw new Error(
      `Failed to download data for ${sourceType} dataset '${dataset.id}' (${dataset.name})`,
    );
  }
  return parquetBlob;
}

/**
 * Reads an uploaded-file dataset's Parquet. A file kept offline has no stored
 * copy, so this device's copy is the only one. Any other file is downloaded,
 * and this device's copy answers when the download fails: offline, or when a
 * cached source record has not yet seen the file made offline-only.
 */
export async function readStoredFileParquet(options: {
  dataset: Readonly<Dataset.T>;
  sourceType: StoredFileSourceType;
  holdsDatasetLease?: boolean;
}): Promise<Blob> {
  const { dataset, sourceType } = options;
  const canWait = sourceType !== "xlsx_file" || !options.holdsDatasetLease;
  if (sourceType === "xlsx_file") {
    const local = await _findLocalParquet({ datasetId: dataset.id, canWait });
    if (local) {
      return local;
    }
  }
  if (await _isKeptOffline({ datasetId: dataset.id, sourceType })) {
    const localParquet = await _findLocalParquet({
      datasetId: dataset.id,
      canWait,
    });
    if (!localParquet) {
      throw new Error(
        `The ${sourceType} dataset '${dataset.id}' (${dataset.name}) is kept offline, and this device has no copy of its rows`,
      );
    }
    return localParquet;
  }
  try {
    return await _downloadParquet({ dataset, sourceType });
  } catch (downloadError) {
    const localParquet = await _findLocalParquet({
      datasetId: dataset.id,
      canWait,
    });
    if (localParquet) {
      return localParquet;
    }
    throw downloadError;
  }
}
