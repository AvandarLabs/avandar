import { collectDatasetIds } from "$/models/DataPage/collectDatasetIds/collectDatasetIds";
import { isNewFormatConfig } from "@/clients/dataPages/drafts/isNewFormatConfig/isNewFormatConfig";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DataPageOfflineStatus } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";

/**
 * How much of a data page can be opened with no network.
 *
 * A data page that references no dataset at all is `"full"`: there is nothing
 * left to download, so it opens offline exactly as it does online.
 *
 * @param options.workspaceDatasetIds Every dataset in the workspace, used to
 *   resolve which of them the data page actually reads.
 * @param options.localDatasetIds The datasets whose parquet is already cached
 *   for the current user in this workspace.
 */
export function getDataPageOfflineStatus(
  options: Readonly<{
    dataPage: DataPage.T;
    workspaceDatasetIds: readonly Dataset.Id[];
    localDatasetIds: ReadonlySet<Dataset.Id>;
  }>,
): DataPageOfflineStatus {
  const { dataPage, workspaceDatasetIds, localDatasetIds } = options;

  if (isNewFormatConfig(dataPage.config)) {
    return "none";
  }

  const referencedIds = collectDatasetIds(dataPage, workspaceDatasetIds);
  if (referencedIds.length === 0) {
    return "full";
  }

  const cachedCount = referencedIds.filter((datasetId) => {
    return localDatasetIds.has(datasetId);
  }).length;

  if (cachedCount === referencedIds.length) {
    return "full";
  }
  return cachedCount === 0 ? "none" : "partial";
}
