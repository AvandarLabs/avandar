import { createLocalCrudClient } from "@avandar/sync";
import { LOCAL_DATASET_RECORD_SPEC } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import type { LocalDatasetRecords } from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import type { LocalStore } from "@avandar/sync";

/**
 * Returns the rows that `LocalDatasetClient` hands to its own operations, so
 * a test can call one of those operations directly.
 */
export function openLocalDatasetRecords(
  store: LocalStore,
): LocalDatasetRecords {
  let openedRecords: LocalDatasetRecords | undefined;
  createLocalCrudClient(
    {
      ...LOCAL_DATASET_RECORD_SPEC,
      modelName: "LocalDataset",
      mutations: ({ records }) => {
        openedRecords = records;
        return {};
      },
    },
    store,
  );
  if (!openedRecords) {
    throw new Error("The client did not hand over its records.");
  }
  return openedRecords;
}
