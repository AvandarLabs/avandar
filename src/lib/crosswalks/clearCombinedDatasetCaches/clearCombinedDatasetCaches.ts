import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import { invalidateCrosswalkQueries } from "@/views/DataManagerApp/CrosswalkView/invalidateCrosswalkQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Refreshes this tab after a combined dataset's SQL, columns, or bindings
 * were written. `clearVirtualDatasetCaches` drops its rows and those of what
 * is built from it. The queries that show the dataset, its columns, or its
 * bindings are marked stale, and so is every crosswalk query, so the
 * crosswalk's new `output_dataset_id` turns the step label into Update
 * combined dataset.
 */
export async function clearCombinedDatasetCaches(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId: Dataset.Id;
    userId: User.Id;
    workspaceId: Workspace.Id;
  }>,
): Promise<void> {
  const { queryClient, datasetId, userId, workspaceId } = options;
  const clients = [DatasetClient, DatasetColumnClient, DictionaryBindingClient];
  await Promise.all([
    clearVirtualDatasetCaches({ queryClient, datasetId, userId, workspaceId }),
    ...clients.map((client) => {
      return queryClient.invalidateQueries({
        queryKey: [client.getClientName()],
      });
    }),
    invalidateCrosswalkQueries(queryClient),
  ]);
}
