import { useMutation } from "@avandar/query-hooks";
import { ActionIcon } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconWorld, IconWorldOff } from "@tabler/icons-react";
import { useState } from "react";
import { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { SourceDatasetClient } from "@/clients/datasets/SourceDatasetClient";
import { deleteRetainedOriginalFromCloud } from "@/clients/storage/DatasetOriginalFileStorageClient/deleteRetainedOriginalFromCloud/deleteRetainedOriginalFromCloud";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { PdfFileDataset } from "$/models/datasets/PdfFileDataset/PdfFileDataset";
import type { XlsxFileDataset } from "$/models/datasets/XlsxFileDataset/XlsxFileDataset";
import type { Workspace } from "$/models/workspaces/Workspace/Workspace";

type OfflineCapableSource =
  | CsvFileDataset.T
  | PdfFileDataset.T
  | XlsxFileDataset.T;

type Props = {
  isInCloudStorage: boolean;
  dataSource: OfflineCapableSource;
};

async function _removeCloudDatasetCopy(options: {
  workspaceId: Workspace.Id;
  datasetId: DatasetId;
  sourceType: DatasetSource.SourceType;
  dataSourceId: OfflineCapableSource["id"];
}) {
  const { workspaceId, datasetId, sourceType, dataSourceId } = options;
  // The retained original goes first so a failure leaves the dataset fully
  // cloud-synced rather than leaving `<datasetId>.original.pdf` readable.
  await deleteRetainedOriginalFromCloud({ workspaceId, datasetId, sourceType });
  await DatasetParquetStorageClient.deleteDataset({ workspaceId, datasetId });
  return SourceDatasetClient.update({
    sourceType,
    id: dataSourceId,
    data: { isInCloudStorage: false },
  });
}

function useMakeOfflineOnlyMutation(
  dataSource: OfflineCapableSource,
  sourceType: DatasetSource.SourceType,
) {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  return useMutation({
    mutationFn: async (datasetId: DatasetId) => {
      return _removeCloudDatasetCopy({
        workspaceId: workspace.id,
        datasetId,
        sourceType,
        dataSourceId: dataSource.id,
      });
    },
    queriesToInvalidate: [
      DatasetClient.QueryKeys.getAll(),
      DatasetClient.QueryKeys.getSourceDataset({
        datasetId: dataSource.datasetId,
        sourceType,
      }),
    ],
    onSuccess: (dataset) => {
      if (DatasetSource.canBeOfflineOnly(dataset)) {
        notifySuccess(
          dataset.isInCloudStorage
            ? t`Dataset is now synced online`
            : t`Dataset is now offline-only`,
        );
      }
    },
    onError: (error) => {
      const message =
        error instanceof Error ? error.message : t`Unknown error`;
      notifyError({ title: t`Unable to make dataset offline-only`, message });
    },
  });
}

function useOpenOfflineToggleModal(options: {
  isInCloudStorage: boolean;
  isPending: boolean;
  onConfirmToggle: () => unknown;
}): () => void {
  const { isInCloudStorage, isPending, onConfirmToggle } = options;
  const { t } = useLingui();
  return () => {
    modals.openConfirmModal({
      title: isInCloudStorage ? t`Make dataset offline-only?` : t`Sync online?`,
      labels: {
        confirm: isInCloudStorage ? t`Make offline-only` : t`Allow syncing`,
        cancel: t`Cancel`,
      },
      confirmProps: {
        color: isInCloudStorage ? "danger" : undefined,
        loading: isPending,
      },
      children: isInCloudStorage ? (
        <Text c="red.8">
          <Trans>
            This dataset will no longer be stored online and can only be
            accessed as long as it is on your personal computer. Nobody on your
            team will be able to access this data. This is recommended only for
            very sensitive data.
          </Trans>
        </Text>
      ) : (
        <Text>
          <Trans>
            This will allow the dataset to be stored online so it can be
            accessed in other devices.
          </Trans>
        </Text>
      ),
      onConfirm: onConfirmToggle,
    });
  };
}

function useOfflineToggleController(
  isInCloudStorage: boolean,
  dataSource: OfflineCapableSource,
): { isPending: boolean; onToggleClick: () => void } {
  const workspace = useCurrentWorkspace();
  const sourceType = DatasetSource.getSourceType(dataSource);
  const [isUploadPending, setIsUploadPending] = useState(false);
  const [makeOfflineOnly, isMakeOfflinePending] = useMakeOfflineOnlyMutation(
    dataSource,
    sourceType,
  );
  const isPending = isMakeOfflinePending || isUploadPending;
  const openToggleModal = useOpenOfflineToggleModal({
    isInCloudStorage,
    isPending,
    onConfirmToggle: () => {
      if (isInCloudStorage) {
        return makeOfflineOnly(dataSource.datasetId);
      }
      setIsUploadPending(true);
      return DatasetParquetStorageClient.startDatasetUpload({
        workspaceId: workspace.id,
        datasetId: dataSource.datasetId,
        sourceType,
      })
        .catch(() => {
          // startDatasetUpload already reports the failure to the user.
        })
        .finally(() => {
          setIsUploadPending(false);
        });
    },
  });

  return {
    isPending,
    onToggleClick: () => {
      if (!isPending) {
        openToggleModal();
      }
    },
  };
}

/**
 * Renders a control for changing a dataset's offline-only status.
 * Use it, for example, in dataset metadata to enable online syncing or
 * keep the dataset offline-only.
 */
export function ToggleOfflineOnlyButton({
  isInCloudStorage,
  dataSource,
}: Props): JSX.Element {
  const { t } = useLingui();
  const offline = useOfflineGate();
  const { isPending, onToggleClick } = useOfflineToggleController(
    isInCloudStorage,
    dataSource,
  );
  const onClick = offline.guard(onToggleClick);

  return (
    <OfflineGated isBlocked={offline.isBlocked}>
      <ActionIcon
        tooltip={
          isInCloudStorage
            ? t`This dataset is synced online. Click to make offline-only.`
            : t`This dataset is offline-only. Click to allow online syncing.`
        }
        variant="default"
        color="neutral"
        aria-label={
          isInCloudStorage ? t`Make offline-only` : t`Allow online syncing`
        }
        data-disabled={isPending || offline.isBlocked || undefined}
        aria-disabled={isPending || offline.isBlocked}
        onClick={onClick}
      >
        {isInCloudStorage ? (
          <IconWorld size={20} />
        ) : (
          <IconWorldOff size={20} />
        )}
      </ActionIcon>
    </OfflineGated>
  );
}
