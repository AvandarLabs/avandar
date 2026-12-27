import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { clearCachedDatasetRows } from "@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { invalidateMapLayerDataQueries } from "@/views/GisApp/layers/invalidateMapLayerDataQueries/invalidateMapLayerDataQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Drops every copy of a places dataset's rows this tab holds, so the map,
 * Data Explorer, and charts re-read them. Called once per places dataset
 * when a map opens. A save clears more, through `clearVirtualDatasetCaches`.
 */
export async function refreshPlacesDatasetCaches(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId: Dataset.Id;
    userId: User.Id;
    workspaceId: Workspace.Id;
  }>,
): Promise<void> {
  const { queryClient, datasetId, userId, workspaceId } = options;
  await clearCachedDatasetRows({ datasetId, userId, workspaceId });
  await forgetVirtualDatasetRecords(queryClient, {
    datasetIds: [datasetId],
    workspaceId,
  });
  await invalidateDatasetRowQueries(queryClient);
  await invalidateMapLayerDataQueries(queryClient);
}
