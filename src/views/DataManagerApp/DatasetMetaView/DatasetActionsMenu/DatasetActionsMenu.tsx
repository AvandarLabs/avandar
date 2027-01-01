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
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifySuccess } from "@/utils/notifications/notify";
import { DatasetCloudSyncMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetCloudSyncMenuItem";
import { DatasetRefreshMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DatasetRefreshMenuItem";
import { DeleteDatasetConfirmBody } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DeleteDatasetConfirmBody";
import { DictionaryMenuItems } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/DictionaryMenuItems";
import { FindLocationsMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/FindLocationsMenuItem/FindLocationsMenuItem";
import { ShareDatasetMenuItem } from "@/views/DataManagerApp/DatasetMetaView/DatasetActionsMenu/ShareDatasetMenuItem";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  /** Cloud-sync control for uploaded datasets that support offline-only. */
  cloudSync?: DatasetCloudSyncControl;

  /** Called with the run's ID when Find locations starts a run. */
  onLocationsRunStarted?: (jobId: BackgroundJob.Id) => void;
};

function useDeleteDatasetAction(dataset: Dataset.T): {
  isLoadingLinkedDatasets: boolean;
  onDelete: () => void;
} {
  const { t } = useLingui();
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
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
          { id: dataset.id },
          {
            onSuccess: () => {
              navigate(AppLinks.dataManagerHome(workspace.slug));
              notifySuccess({
                title: t`Dataset deleted`,
                message: t`${dataset.name} deleted successfully`,
              });
            },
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
 * finding locations from addresses, live-source refresh, and deletion.
 *
 * Delete sits at the foot behind a confirmation naming linked datasets so the
 * most destructive action stays separate from everyday operations.
 */
export function DatasetActionsMenu(props: Readonly<Props>): ReactNode {
  const { cloudSync, dataset, onLocationsRunStarted } = props;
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
        <FindLocationsMenuItem
          dataset={dataset}
          onRunStarted={onLocationsRunStarted}
        />
        <DatasetRefreshMenuItem dataset={dataset} />
        <Menu.Item
          color="danger"
          leftSection={<IconTrash size={16} aria-hidden />}
          // The confirmation names the linked datasets, so it waits for them.
          disabled={isLoadingLinkedDatasets}
          onClick={onDelete}
        >
          <Trans>Delete Dataset</Trans>
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
