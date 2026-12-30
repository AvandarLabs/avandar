import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { DataExplorerDeleteDatasetMenuItem } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerDeleteDatasetMenuItem";
import { refreshQueriesAfterVirtualDatasetSave } from "@/views/DataExplorerApp/DataExplorerSaveMenu/refreshQueriesAfterVirtualDatasetSave/refreshQueriesAfterVirtualDatasetSave";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { ReactNode } from "react";

type OpenDatasetMenuActions = {
  saveOverDataset: ReturnType<typeof VirtualDatasetClient.useUpdate>[0];
  isSavingOver: boolean;
  deleteDataset: ReturnType<typeof DatasetClient.useFullDelete>[0];
  isDeletingDataset: boolean;
};

function useOpenDatasetMenuActions(): OpenDatasetMenuActions {
  const { t } = useLingui();
  const dispatch = DataExplorerStateManager.useDispatch();
  const [saveOverDataset, isSavingOver] = VirtualDatasetClient.useUpdate({
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: async () => {
      notifySuccess(t`Dataset saved.`);
      // `AvaQueryClient` is the client QETL caches `raw_sql` in.
      await refreshQueriesAfterVirtualDatasetSave(AvaQueryClient);
    },
    onError: (error) => {
      notifyError(t`Failed to save dataset: ${error.message}`);
    },
  });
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
              id: openDataset.virtualDatasetId,
              data: { rawSql },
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
