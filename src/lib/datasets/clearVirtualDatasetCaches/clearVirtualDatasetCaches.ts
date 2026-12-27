import { where } from "@avandar/utils";
import { isDesktop } from "$/platform/isDesktop";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { getDatasetIdsBuiltFrom } from "@/lib/datasets/getDatasetIdsBuiltFrom/getDatasetIdsBuiltFrom";
import { clearCachedDatasetRows } from "@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { invalidateMapLayerDataQueries } from "@/views/GisApp/layers/invalidateMapLayerDataQueries/invalidateMapLayerDataQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

/**
 * Clears cached rows for a saved virtual dataset and datasets built from it,
 * then invalidates row queries. Throws if the virtual datasets cannot be read.
 */
export async function clearVirtualDatasetCaches(
  options: Readonly<{
    queryClient: QueryClient;
    datasetId: Dataset.Id;
    userId: User.Id;
    workspaceId: Workspace.Id;
  }>,
): Promise<void> {
  const { queryClient, datasetId, userId, workspaceId } = options;
  await forgetVirtualDatasetRecords(queryClient, {
    datasetIds: [datasetId],
    workspaceId,
    localRecords: isDesktop(),
  });
  const virtualDatasets = VirtualDatasetClient.getAll(
    where("workspace_id", "eq", workspaceId),
  );
  const [derivedResult] = await Promise.allSettled([virtualDatasets]);
  await clearCachedDatasetRows({
    datasetId,
    userId,
    workspaceId,
    derivedDatasetIds:
      derivedResult.status === "fulfilled"
        ? getDatasetIdsBuiltFrom({
            datasetId,
            virtualDatasets: derivedResult.value,
          })
        : [],
  });
  await Promise.all([
    invalidateDatasetRowQueries(queryClient),
    invalidateMapLayerDataQueries(queryClient),
  ]);
  if (derivedResult.status === "rejected") {
    throw derivedResult.reason;
  }
}
