import { prop } from "@avandar/utils";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Reads which of the given datasets have saved location settings in the
 * workspace. Read fresh, not from the query cache: publishing writes what
 * visitors see until the next publish.
 *
 * Called by `preparePublishSnapshot` so whole-dataset snapshots of located
 * datasets run through the workspace query instead of copying raw Parquet.
 */
export async function getLocatedDatasetIds(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    workspaceId: Workspace.Id;
  }>,
): Promise<Dataset.Id[]> {
  const uniqueDatasetIds = [...new Set(options.datasetIds)];
  if (uniqueDatasetIds.length === 0) {
    return [];
  }
  const bindings = await DatasetGeocodingBindingClient.getAll({
    where: {
      dataset_id: { in: uniqueDatasetIds },
      workspace_id: { eq: options.workspaceId },
    },
  });
  return [...new Set(bindings.map(prop("datasetId")))];
}
