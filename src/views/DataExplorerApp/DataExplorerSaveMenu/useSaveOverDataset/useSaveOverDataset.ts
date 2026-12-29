import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

/** The open dataset to save over, and the SQL that now defines it. */
export type SaveOverDatasetOptions = {
  datasetId: Dataset.Id;
  datasetName: string;
  virtualDatasetId: VirtualDataset.Id;
  rawSql: string;
};

/** Clears cached rows for a saved dataset and returns whether it succeeded. */
async function _clearRows({
  datasetId,
  userId,
  workspaceId,
  savedVirtualDataset,
}: Readonly<{
  datasetId: Dataset.Id;
  userId: User.Id | undefined;
  workspaceId: Workspace.Id;
  savedVirtualDataset: VirtualDataset.T;
}>): Promise<boolean> {
  try {
    if (!userId) {
      throw new Error("No signed-in user to clear the cached rows of");
    }
    await clearVirtualDatasetCaches({
      queryClient: AvaQueryClient,
      datasetId,
      userId,
      workspaceId,
      savedVirtualDataset,
    });
    return true;
  } catch (error) {
    Logger.error(error, { devMsg: "Clearing a saved dataset's rows failed" });
    return false;
  }
}

/** Saves the Data Explorer SQL over the open dataset and clears cached rows. */
export function useSaveOverDataset(): [
  saveOverDataset: (options: SaveOverDatasetOptions) => void,
  isSaving: boolean,
] {
  const { t } = useLingui();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();
  const [saveOverDataset, isSaving] = useMutation({
    mutationFn: async (options: SaveOverDatasetOptions) => {
      const savedVirtualDataset = await VirtualDatasetClient.update({
        id: options.virtualDatasetId,
        data: { rawSql: options.rawSql },
      });
      return await _clearRows({
        datasetId: options.datasetId,
        userId: user?.id,
        workspaceId: workspace.id,
        savedVirtualDataset,
      });
    },
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: (areRowsCleared, { datasetName }) => {
      if (!areRowsCleared) {
        notifyError(
          t`${datasetName} was saved, but this device may still show its old rows. Reload the page to refresh them.`,
        );
      }
      notifySuccess(t`Dataset saved.`);
    },
    onError: (error: Error, { datasetName }) => {
      Logger.error(error, { devMsg: "Saving over a dataset failed" });
      // A retry rewrites the same row's SQL, so it cannot create a copy.
      notifyError({
        title: t`We could not confirm that ${datasetName} was saved`,
        message: t`Your changes may not have been saved. Check your internet connection, then choose Save: ${datasetName} from the Save menu again. This updates the same dataset, so it will not create a copy.`,
      });
    },
  });
  return [saveOverDataset, isSaving];
}
