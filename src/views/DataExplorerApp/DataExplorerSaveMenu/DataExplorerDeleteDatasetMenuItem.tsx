import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Menu, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { UseMutationResultTuple } from "@avandar/query-hooks";
import type { ReactNode } from "react";

type Props = {
  isDeletingDataset: boolean;
  /** Receives the dataset as the confirmation showed it. */
  onDelete: (openDataset: OpenDatasetInfo) => void;
  openDatasetName: string;
};

/** Returns an `onError` handler for a failed read before the confirmation. */
function useNotifyConfirmError(): (error: Error) => void {
  const { t } = useLingui();
  return (error) => {
    Logger.error(error, {
      devMsg: "Reading a dataset before its delete failed",
    });
    notifyError({
      title: t`Could not open the delete confirmation`,
      message: t`Nothing was deleted. Check your internet connection, then select Delete again.`,
    });
  };
}

/**
 * Returns a function that asks the person to confirm the delete of a dataset.
 * After a reload it first reads the dataset, so that they confirm the one that
 * is stored now. One that no longer exists is shown as the URL named it.
 */
function useConfirmDelete(
  onDelete: Props["onDelete"],
): UseMutationResultTuple<OpenDatasetInfo, OpenDatasetInfo> {
  const { t } = useLingui();
  return useMutation({
    mutationFn: async (openDataset: OpenDatasetInfo) => {
      const seenDataset =
        openDataset.seenDataset ??
        (await DatasetClient.getById({ id: openDataset.datasetId }));
      return { ...openDataset, seenDataset };
    },
    onSuccess: (openDataset) => {
      const openDatasetName = openDataset.seenDataset?.name ?? openDataset.name;
      modals.openConfirmModal({
        title: t`Delete dataset`,
        children: (
          <Text size="sm">
            <Trans>
              Permanently delete <strong>{openDatasetName}</strong>?
            </Trans>
          </Text>
        ),
        labels: { confirm: t`Delete`, cancel: t`Cancel` },
        confirmProps: { color: "danger" },
        onConfirm: () => {
          onDelete(openDataset);
        },
      });
    },
    onError: useNotifyConfirmError(),
  });
}

/** Confirms and deletes the dataset currently open in Explorer. */
export function DataExplorerDeleteDatasetMenuItem({
  isDeletingDataset,
  onDelete,
  openDatasetName,
}: Readonly<Props>): ReactNode {
  const openDataset = DataExplorerStateManager.useState().openDataset;
  const [confirmDelete, isReadingDataset] = useConfirmDelete(onDelete);
  return (
    <Menu.Item
      color="danger"
      disabled={isDeletingDataset || isReadingDataset}
      onClick={() => {
        if (!openDataset) {
          return;
        }
        confirmDelete(openDataset);
      }}
    >
      <Trans>Delete: {openDatasetName}</Trans>
    </Menu.Item>
  );
}
