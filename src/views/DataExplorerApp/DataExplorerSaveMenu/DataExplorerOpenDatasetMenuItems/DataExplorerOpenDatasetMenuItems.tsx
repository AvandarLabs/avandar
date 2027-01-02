import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { useIsMutating } from "@tanstack/react-query";
import { webSaveErrorMessage } from "$/copy/webSaveErrorMessage";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { deleteLocalDatasetCopy } from "@/clients/datasets/deleteLocalDatasetCopy";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { useNotifyDatasetUnavailable } from "@/hooks/datasets/useNotifyDatasetUnavailable";
import { isRefusedWebSaveError } from "@/utils/isRefusedWebSaveError/isRefusedWebSaveError";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { DataExplorerDeleteDatasetMenuItem } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerDeleteDatasetMenuItem";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { ReactNode } from "react";

/** The SQL to save over the query of a virtual dataset. */
type SaveOverOptions = Readonly<{
  virtualDatasetId: VirtualDataset.Id;
  openDataset: OpenDatasetInfo;
  rawSql: string;
}>;

type DeleteOptions = Pick<OpenDatasetInfo, "datasetId" | "seenDataset">;

type OpenDatasetMenuActions = {
  saveOverDataset: (options: SaveOverOptions) => void;
  isSavingOver: boolean;
  deleteDataset: (options: DeleteOptions) => void;
  isDeletingDataset: boolean;
};

const SAVE_OVER_MUTATION_KEY = ["DataExplorer", "saveOverDataset"];

/**
 * Returns the virtual dataset as the person saw it, for a save to name. After
 * a reload, the stored one is what they saw if it did not change since. If it
 * did, or if the URL cannot tell, they had only the query of the URL in front
 * of them, and the server keeps the stored query for its author.
 */
function _getSeenVirtualDataset({
  openDataset: { seenVirtualDataset, restoredFromUrl },
  storedVirtualDataset,
}: Readonly<{
  openDataset: OpenDatasetInfo;
  storedVirtualDataset: VirtualDataset.T;
}>): VirtualDataset.T {
  if (seenVirtualDataset) {
    return seenVirtualDataset;
  }
  return restoredFromUrl?.seenUpdatedAt === storedVirtualDataset.updatedAt
    ? storedVirtualDataset
    : { ...storedVirtualDataset, rawSql: restoredFromUrl?.rawSql ?? "" };
}

/**
 * Saves over the query of a virtual dataset. Resolves undefined, and saves
 * nothing, when it no longer exists.
 */
async function _saveOverVirtualDataset({
  virtualDatasetId,
  openDataset,
  rawSql,
}: SaveOverOptions): Promise<VirtualDataset.T | undefined> {
  const storedVirtualDataset = await VirtualDatasetClient.getById({
    id: virtualDatasetId,
  });
  if (!storedVirtualDataset) {
    return undefined;
  }
  return await VirtualDatasetClient.update({
    from: _getSeenVirtualDataset({ openDataset, storedVirtualDataset }),
    data: { rawSql },
  });
}

/**
 * Deletes the open dataset as the person saw it when they confirmed. Without a
 * seen record it could not be read, so only the copy on this computer is
 * removed, as `fullDelete` does too.
 */
async function _deleteOpenDataset({
  datasetId,
  seenDataset,
}: DeleteOptions): Promise<{ wasDeleted: boolean }> {
  if (!seenDataset) {
    await deleteLocalDatasetCopy(datasetId);
    return { wasDeleted: false };
  }
  return await DatasetClient.fullDelete({ from: seenDataset });
}

/** Returns an `onError` handler for a save over a dataset. */
function useNotifySaveOverError(): (error: Error) => void {
  const { t } = useLingui();
  return (error) => {
    Logger.error(error, { devMsg: "Saving over a dataset failed" });
    if (!isRefusedWebSaveError(error)) {
      notifyError({
        title: t`We could not confirm that your dataset was saved`,
        message: t`Your query is still open. Save it again in a moment.`,
      });
      return;
    }
    const isGone =
      error.reason === "unavailable" || error.reason === "deleted";
    notifyError({
      title: t`Your dataset was not saved`,
      message: isGone
        ? t`To keep your query, save it as a new dataset.`
        : webSaveErrorMessage(error.reason),
    });
  };
}

/** Saves the open query over the dataset that it came from. */
function useSaveOverDataset(): Pick<
  OpenDatasetMenuActions,
  "saveOverDataset" | "isSavingOver"
> {
  const { t } = useLingui();
  const dispatch = DataExplorerStateManager.useDispatch();
  const [saveOverDataset] = useMutation({
    mutationKey: SAVE_OVER_MUTATION_KEY,
    mutationFn: _saveOverVirtualDataset,
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: (savedDataset) => {
      if (!savedDataset) {
        notifyError({
          title: t`This dataset is no longer available`,
          message: t`To keep your query, save it as a new dataset.`,
        });
        return;
      }
      dispatch.setSeenVirtualDataset(savedDataset);
      notifySuccess(t`Dataset saved.`);
    },
    onError: useNotifySaveOverError(),
  });
  // Counted across the app, because the menu forgets its own save when it
  // closes. A second save must wait to name what the first one stored.
  const isSavingOver =
    useIsMutating({ mutationKey: SAVE_OVER_MUTATION_KEY }) > 0;
  return { saveOverDataset, isSavingOver };
}

function useOpenDatasetMenuActions(): OpenDatasetMenuActions {
  const { t } = useLingui();
  const dispatch = DataExplorerStateManager.useDispatch();
  const { saveOverDataset, isSavingOver } = useSaveOverDataset();
  const notifyDeleteError = useNotifyDatasetDeleteError();
  const notifyUnavailable = useNotifyDatasetUnavailable();
  const [deleteDataset, isDeletingDataset] = useMutation({
    mutationFn: _deleteOpenDataset,
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: ({ wasDeleted }, { datasetId }) => {
      dispatch.closeDeletedDataset(datasetId);
      if (!wasDeleted) {
        notifyUnavailable();
        return;
      }
      notifySuccess(t`Dataset deleted.`);
    },
    onError: notifyDeleteError,
  });
  return { saveOverDataset, isSavingOver, deleteDataset, isDeletingDataset };
}

/** Save-over and delete items for the dataset currently open in Explorer. */
export function DataExplorerOpenDatasetMenuItems(): ReactNode {
  const state = DataExplorerStateManager.useState();
  const { saveOverDataset, isSavingOver, deleteDataset, isDeletingDataset } =
    useOpenDatasetMenuActions();
  if (!state.openDataset) {
    return null;
  }
  const { openDataset, rawSql } = state;
  return (
    <>
      {openDataset.virtualDatasetId ? (
        <Menu.Item
          disabled={!rawSql || isSavingOver}
          onClick={() => {
            if (!rawSql || !openDataset.virtualDatasetId) {
              return;
            }
            saveOverDataset({
              virtualDatasetId: openDataset.virtualDatasetId,
              openDataset,
              rawSql,
            });
          }}
        >
          <Trans>Save: {openDataset.name}</Trans>
        </Menu.Item>
      ) : null}
      <DataExplorerDeleteDatasetMenuItem
        isDeletingDataset={isDeletingDataset}
        onDelete={deleteDataset}
        openDatasetName={openDataset.name}
      />
      <Menu.Divider />
    </>
  );
}
