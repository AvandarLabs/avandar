import { getIsOnline } from "@avandar/browser-utils";
import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { isDesktop } from "$/platform/isDesktop";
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

/**
 * Database error codes for a save that was refused (42501) or that matched no
 * row it may update (PGRST116), so the dataset is known not to be saved.
 */
const NOT_SAVED_ERROR_CODES = new Set(["42501", "PGRST116"]);

/** Returns whether a failed save carries a code that means it was not saved. */
function _isNotSavedError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    NOT_SAVED_ERROR_CODES.has(error.code)
  );
}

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

/** Returns a handler that logs a failed save and tells the user what to do. */
function useNotifySaveOverDatasetError(): (
  error: Error,
  options: SaveOverDatasetOptions,
) => void {
  const { t } = useLingui();
  return (error, options) => {
    const { datasetName } = options;
    Logger.error(error, { devMsg: "Saving over a dataset failed" });
    if (_isNotSavedError(error)) {
      notifyError({
        title: t`${datasetName} was not saved`,
        message: t`You may not have permission to edit this dataset, or it may have been deleted. If it is still in Data Sources, ask a workspace admin for edit access.`,
      });
      return;
    }
    // `options.datasetName`, not `datasetName`, extracts as the menu item's own
    // `Save: {0}` message, so the label matches the menu exactly.
    const saveMenuItem = t`Save: ${options.datasetName}`;
    // A retry rewrites the same row's SQL, so it cannot create a copy.
    // Desktop saves to this device, so being offline cannot cause it there.
    notifyError({
      title: t`We could not confirm that ${datasetName} was saved`,
      message:
        !isDesktop() && !getIsOnline()
          ? t`You're offline. Reconnect to the internet, then choose ${saveMenuItem} from the Save menu again. This updates the same dataset, so it will not create a copy.`
          : t`Your changes may not have been saved. Try choosing ${saveMenuItem} from the Save menu again in a moment. This updates the same dataset, so it will not create a copy.`,
    });
  };
}

/** Saves the Data Explorer SQL over the open dataset and clears cached rows. */
export function useSaveOverDataset(): [
  saveOverDataset: (options: SaveOverDatasetOptions) => void,
  isSaving: boolean,
] {
  const { t } = useLingui();
  const notifySaveError = useNotifySaveOverDatasetError();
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
    onError: notifySaveError,
  });
  return [saveOverDataset, isSaving];
}
