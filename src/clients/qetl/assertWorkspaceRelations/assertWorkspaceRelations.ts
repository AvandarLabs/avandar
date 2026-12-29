import { getIsOnline } from "@avandar/browser-utils";
import { prop, where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Authorizes the dataset references in a workspace query and returns their IDs.
 * `WorkspaceQuerySession` supplies its direct catalog reader for rebuilds.
 * Ordinary queries use cached records offline and fetch query records online.
 */
export async function assertWorkspaceRelations(
  options: Readonly<{
    workspaceId: Workspace.Id;
    referencedDatasetIds: readonly string[];
    getWorkspaceDatasetIds?: () => Promise<readonly Dataset.Id[]>;
  }>,
): Promise<Dataset.Id[]> {
  const referencedIds = Array.from(
    new Set(options.referencedDatasetIds),
  ) as Dataset.Id[];

  // A statement naming no relation cannot name an unauthorized one, and asking
  // for the dataset list to prove that would put a read on every such query.
  if (referencedIds.length === 0) {
    return [];
  }

  const cachedDatasets = DatasetClient.withCache(AvaQueryClient);
  const reader =
    getIsOnline() === false
      ? cachedDatasets.withEnsureQueryData()
      : cachedDatasets.withFetchQuery();
  const workspaceDatasetIds = new Set(
    options.getWorkspaceDatasetIds
      ? await options.getWorkspaceDatasetIds()
      : (
          await reader.getAll(where("workspace_id", "eq", options.workspaceId))
        ).map(prop("id")),
  );

  const deniedDatasetIds = referencedIds.filter((datasetId) => {
    return !workspaceDatasetIds.has(datasetId);
  });

  // An empty workspace list is an answer (deny every reference), never a cache
  // miss worth retrying, exactly as it is for membership.
  if (deniedDatasetIds.length > 0) {
    throw new WorkspaceRelationsDeniedError({
      workspaceId: options.workspaceId,
      deniedDatasetIds,
    });
  }

  return referencedIds;
}
