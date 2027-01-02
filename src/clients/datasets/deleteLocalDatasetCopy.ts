import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * Deletes everything that this computer keeps of a dataset, if it keeps
 * anything. Use it where a person deletes a dataset, also one that they can no
 * longer read.
 *
 * It includes the original file of an offline-only dataset, which exists
 * nowhere else. To only have the data read again, call
 * `LocalDatasetClient.dropLocalDataset`, which keeps that file.
 */
export async function deleteLocalDatasetCopy(
  datasetId: Dataset.Id,
): Promise<void> {
  const localDataset = await LocalDatasetClient.getById({ id: datasetId });
  if (!localDataset) {
    return;
  }
  await LocalDatasetClient.delete({ id: localDataset.datasetId });
  await DuckDbClient.dropTableViewAndFile({
    tableOrViewName: localDataset.datasetId,
  });
}
