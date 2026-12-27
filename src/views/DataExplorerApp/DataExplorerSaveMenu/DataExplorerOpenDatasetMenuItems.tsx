import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { DataExplorerDeleteDatasetMenuItem } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerDeleteDatasetMenuItem";
import type { useSaveOverDataset } from "@/views/DataExplorerApp/DataExplorerSaveMenu/useSaveOverDataset/useSaveOverDataset";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { ReactNode } from "react";

type OpenDatasetMenuActions = {
  deleteDataset: ReturnType<typeof DatasetClient.useFullDelete>[0];
  isDeletingDataset: boolean;
};

function useOpenDatasetMenuActions(): OpenDatasetMenuActions {
  const { t } = useLingui();
  const dispatch = DataExplorerStateManager.useDispatch();
  const notifyDeleteError = useNotifyDatasetDeleteError({
    onOtherError: (error) => {
      notifyError(t`Failed to delete dataset: ${error.message}`);
    },
  });
  const [deleteDataset, isDeletingDataset] = DatasetClient.useFullDelete({
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: () => {
      dispatch.setQueryTrigger("structured_change");
      dispatch.setOpenDataset(undefined);
      dispatch.setRawSql(undefined);
      notifySuccess(t`Dataset deleted.`);
    },
    onError: notifyDeleteError,
  });
  return { deleteDataset, isDeletingDataset };
}

/** Save-over and delete items for the dataset currently open in Explorer. */
export function DataExplorerOpenDatasetMenuItems({
  saveOverDataset,
  isSavingOver,
}: Readonly<{
  saveOverDataset: ReturnType<typeof useSaveOverDataset>[0];
  isSavingOver: boolean;
}>): ReactNode {
  const state = DataExplorerStateManager.useState();
  const { deleteDataset, isDeletingDataset } = useOpenDatasetMenuActions();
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
              datasetId: openDataset.datasetId,
              datasetName: openDataset.name,
              virtualDatasetId: openDataset.virtualDatasetId,
              rawSql,
            });
          }}
        >
          <Trans>Save: {openDataset.name}</Trans>
        </Menu.Item>
      ) : null}
      <DataExplorerDeleteDatasetMenuItem
        isDeletingDataset={isDeletingDataset}
        onDelete={(datasetId) => {
          deleteDataset({ id: datasetId });
        }}
        openDatasetName={openDataset.name}
      />
      <Menu.Divider />
    </>
  );
}
