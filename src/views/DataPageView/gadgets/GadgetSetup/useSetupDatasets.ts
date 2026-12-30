import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** Lists readable workspace data and its fields for chart and number setup. */
export function useSetupDatasets(): readonly Dataset.WithColumns[] {
  const workspace = useCurrentWorkspace();
  const [datasets] = DatasetClient.useGetAllDatasetsWithColumns(
    where("workspace_id", "eq", workspace.id),
  );
  return datasets ?? [];
}
