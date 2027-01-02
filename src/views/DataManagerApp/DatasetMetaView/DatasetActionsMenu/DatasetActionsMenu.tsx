import { ActionIcon } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconDotsVertical, IconTrash } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { POPOVER_Z_INDEX } from "@/config/Theme";
import { useLinkedDatasets } from "@/hooks/datasets/useLinkedDatasets/useLinkedDatasets";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { useNotifyDatasetUnavailable } from "@/hooks/datasets/useNotifyDatasetUnavailable";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifySuccess } from "@/utils/notifications/notify";
import { DatasetCloudSyncMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetCloudSyncMenuItem";
import { DatasetRefreshMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetRefreshMenuItem";
import { DeleteDatasetConfirmBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DeleteDatasetConfirmBody";
import { DictionaryMenuItems } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DictionaryMenuItems";
import { ShareDatasetMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/ShareDatasetMenuItem";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  /** Cloud-sync control for uploaded datasets that support offline-only. */
  cloudSync?: DatasetCloudSyncControl;
  /** Whether an edit of the dataset is being saved. */
  isSaving?: boolean;
};

/** Leaves the page of a dataset after its delete and says what happened. */
function useFinishDatasetDelete(
  dataset: Dataset.T,
): (result: Readonly<{ wasDeleted: boolean }>) => void {
  const { t } = useLingui();
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const notifyUnavailable = useNotifyDatasetUnavailable();
  return ({ wasDeleted }) => {
    navigate(AppLinks.dataManagerHome(workspace.slug));
    if (!wasDeleted) {
      notifyUnavailable();
      return;
    }
    notifySuccess({
      title: t`Dataset deleted`,
      message: t`${dataset.name} deleted successfully`,
    });
  };
}

function useDeleteDatasetAction(dataset: Dataset.T): {
  isLoadingLinkedDatasets: boolean;
  onDelete: () => void;
} {
  const { t } = useLingui();
  const finishDelete = useFinishDatasetDelete(dataset);
  const { linkedDatasets, isLoading: isLoadingLinkedDatasets } =
    useLinkedDatasets(dataset.id);
  const notifyDeleteError = useNotifyDatasetDeleteError();
  const [deleteDataset, isDeletePending] = DatasetClient.useFullDelete({
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onError: notifyDeleteError,
  });

  const onDelete = (): void => {
    modals.openConfirmModal({
      title: t`Delete dataset`,
      children: (
        <DeleteDatasetConfirmBody
          datasetName={dataset.name}
          linkedDatasets={linkedDatasets}
        />
      ),
      labels: { confirm: t`Delete`, cancel: t`Cancel` },
      confirmProps: { color: "danger", loading: isDeletePending },
      onConfirm: () => {
        deleteDataset(
          { from: dataset },
          {
            onSuccess: finishDelete,
          },
        );
      },
    });
  };

  return { isLoadingLinkedDatasets, onDelete };
}

/**
 * Overflow menu in `DatasetMetaView` holding whole-dataset actions: sharing,
 * switching between online sync and offline-only storage, dictionary tools,
 * live-source refresh, and deletion.
 *
 * Delete sits at the foot behind a confirmation naming linked datasets so the
 * most destructive action stays separate from everyday operations.
 */
export function DatasetActionsMenu({
  dataset,
  cloudSync,
  isSaving = false,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { isLoadingLinkedDatasets, onDelete } = useDeleteDatasetAction(dataset);

  return (
    <Menu position="bottom-end" width={300} zIndex={POPOVER_Z_INDEX}>
      <Menu.Target>
        <ActionIcon
          variant="default"
          color="neutral"
          tooltip={t`More dataset actions`}
          aria-label={t`More dataset actions`}
        >
          <IconDotsVertical size={16} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <ShareDatasetMenuItem dataset={dataset} />
        {cloudSync ? <DatasetCloudSyncMenuItem cloudSync={cloudSync} /> : null}
        <Menu.Divider />
        <DictionaryMenuItems
          datasetId={dataset.id}
          sourceType={dataset.sourceType}
        />
        <DatasetRefreshMenuItem dataset={dataset} />
        <Menu.Item
          color="danger"
          leftSection={<IconTrash size={16} aria-hidden />}
          // The confirmation names the linked datasets, so it waits for them.
          // The delete names the record that a running save will return.
          disabled={isLoadingLinkedDatasets || isSaving}
          onClick={onDelete}
        >
          <Trans>Delete Dataset</Trans>
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
