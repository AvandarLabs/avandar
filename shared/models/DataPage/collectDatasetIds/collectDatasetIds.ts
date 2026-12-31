import type { DataPage } from "$/models/DataPage/DataPage.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/**
 * Returns dataset ids referenced in data page config (SQL in viz blocks),
 * scoped
 * to ids known to belong to the workspace.
 */
export function collectDatasetIds(
  dataPage: DataPage.T,
  workspaceDatasetIds: readonly Dataset.Id[],
): Dataset.Id[] {
  const configText = JSON.stringify(dataPage.config ?? {});
  return workspaceDatasetIds.filter((datasetId) => {
    return configText.includes(datasetId);
  });
}
