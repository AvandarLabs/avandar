import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { UseQueryResultTuple } from "@avandar/query-hooks";

const CHART_METADATA_FRESHNESS = {
  refetchOnMount: "always",
  staleTime: 0,
} as const;

/** Queries dataset columns for publish planning. */
export function usePublishDatasetColumns({
  workspaceId,
  datasetIds,
  verifyOnMount = false,
}: Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  datasetIds: Dataset.Id[];
  verifyOnMount?: boolean;
}>): UseQueryResultTuple<DatasetColumn.T[]> {
  return DatasetColumnClient.useGetAll({
    where: {
      dataset_id: { in: datasetIds },
      workspace_id: { eq: workspaceId },
    },
    useQueryOptions: {
      enabled: datasetIds.length > 0,
      ...(verifyOnMount ? CHART_METADATA_FRESHNESS : {}),
    },
  });
}
