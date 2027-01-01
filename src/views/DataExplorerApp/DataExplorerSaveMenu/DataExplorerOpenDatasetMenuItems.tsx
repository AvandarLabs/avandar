import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { DataExplorerDeleteDatasetMenuItem } from "@/views/DataExplorerApp/DataExplorerSaveMenu/DataExplorerDeleteDatasetMenuItem";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { ReactNode } from "react";

/** The SQL to save over the query of a virtual dataset. */
type SaveOverOptions = Readonly<{
  virtualDatasetId: VirtualDataset.Id;
  rawSql: string;
}>;

type OpenDatasetMenuActions = {
  saveOverDataset: (options: SaveOverOptions) => void;
  isSavingOver: boolean;
  deleteDataset: ReturnType<typeof DatasetClient.useFullDelete>[0];
  isDeletingDataset: boolean;
};

/**
 * Saves over the query of a virtual dataset. The open dataset is known only by
 * its ID, so the stored record is read just before. Resolves undefined, and
 * saves nothing, when it no longer exists.
 */
async function _saveOverVirtualDataset({
  virtualDatasetId,
  rawSql,
}: SaveOverOptions): Promise<VirtualDataset.T | undefined> {
  const virtualDataset = await VirtualDatasetClient.getById({
    id: virtualDatasetId,
  });
  if (!virtualDataset) {
    return undefined;
  }
  return await VirtualDatasetClient.update({
    from: virtualDataset,
    data: { rawSql },
  });
}

function useOpenDatasetMenuActions(): OpenDatasetMenuActions {
  const { t } = useLingui();
  const dispatch = DataExplorerStateManager.useDispatch();
  const [saveOverDataset, isSavingOver] = useMutation({
    mutationFn: _saveOverVirtualDataset,
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: (savedDataset) => {
      if (!savedDataset) {
        notifyError({
          title: t`This dataset was deleted`,
          message: t`To keep your query, save it as a new dataset.`,
        });
        return;
      }
      notifySuccess(t`Dataset saved.`);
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
