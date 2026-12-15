import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { useState } from "react";
import { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { SourceDatasetClient } from "@/clients/datasets/SourceDatasetClient";
import { deleteRetainedOriginalFromCloud } from "@/clients/storage/DatasetOriginalFileStorageClient/deleteRetainedOriginalFromCloud/deleteRetainedOriginalFromCloud";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Source models that support switching between cloud sync and offline-only. */
export type CloudSyncableDatasetSource =
  DatasetSource.T<DatasetSource.ManuallyUploadableSourceType>;

/** Current online/offline-only sync state shown on a dataset header. */
export type DatasetCloudSyncStatus =
  | "synced_online"
  | "offline_only"
  | "syncing_online"
  | "making_offline_only";

/**
 * Shared cloud-sync state and toggle handler consumed by
 * `DatasetSyncStatusPill` and `DatasetActionsMenu` via `DatasetMetaView`.
 */
export type DatasetCloudSyncControl = Readonly<{
  status: DatasetCloudSyncStatus;
  isInCloudStorage: boolean;
  isPending: boolean;
  isOfflineBlocked: boolean;
  openToggleConfirm: () => void;
}>;

async function _removeDatasetFromCloudStorage(
  options: Readonly<{
    source: CloudSyncableDatasetSource;
    sourceType: DatasetSource.ManuallyUploadableSourceType;
    workspaceId: Workspace.Id;
  }>,
): Promise<DatasetSource.T> {
  const { source, sourceType, workspaceId } = options;

  // The retained original goes first, and a failure here aborts the whole
  // operation. Deleting the parquet while `<datasetId>.original.pdf` sat in
  // the workspaces bucket would leave the original readable by anyone with
  // `viewer` on the dataset, which is precisely what the user just asked us
  // to prevent. Doing it first also means a failure leaves the dataset fully
  // cloud-synced and self-consistent instead of half-migrated.
  await deleteRetainedOriginalFromCloud({
    workspaceId,
    datasetId: source.datasetId,
    sourceType,
  });

  await DatasetParquetStorageClient.deleteDataset({
    workspaceId,
    datasetId: source.datasetId,
  });

  return SourceDatasetClient.update({
    sourceType,
    id: source.id,
    data: { isInCloudStorage: false },
  });
}

function _getCloudSyncStatus(
  options: Readonly<{
    isInCloudStorage: boolean;
    isUploadPending: boolean;
    isMakeOfflinePending: boolean;
  }>,
): DatasetCloudSyncStatus {
  if (options.isMakeOfflinePending) {
    return "making_offline_only";
  }
  if (options.isUploadPending) {
    return "syncing_online";
  }
  return options.isInCloudStorage ? "synced_online" : "offline_only";
}

type OpenCloudSyncConfirmModalOptions = {
  isInCloudStorage: boolean;
  isPending: boolean;
  labels: Readonly<{
    title: string;
    confirm: string;
    cancel: string;
  }>;
  onConfirm: () => unknown;
};

function _openCloudSyncConfirmModal(
  options: Readonly<OpenCloudSyncConfirmModalOptions>,
): void {
  const { isInCloudStorage, isPending, labels, onConfirm } = options;

  modals.openConfirmModal({
    title: labels.title,
    labels: {
      confirm: labels.confirm,
      cancel: labels.cancel,
    },
    confirmProps: {
      color: isInCloudStorage ? "danger" : undefined,
      loading: isPending,
    },
    children: isInCloudStorage ? (
      <Text c="danger.8">
        <Trans>
          This dataset will no longer be stored online and can only be accessed
          as long as it is on this computer. Nobody on your team will be able to
          access this data. This is recommended only for very sensitive data.
        </Trans>
      </Text>
    ) : (
      <Text>
        <Trans>
          This will store the dataset online so teammates and other devices can
          open it.
        </Trans>
      </Text>
    ),
    onConfirm,
  });
}

type OfflineOnlyTarget = Readonly<{
  source: CloudSyncableDatasetSource;
  sourceType: DatasetSource.ManuallyUploadableSourceType;
}>;

function _getCloudSyncSourceType(
  source: CloudSyncableDatasetSource | undefined,
): DatasetSource.ManuallyUploadableSourceType | undefined {
  const rawSourceType = source
    ? DatasetSource.getSourceType(source)
    : undefined;
  return rawSourceType && DatasetSource.canBeOfflineOnly(rawSourceType)
    ? rawSourceType
    : undefined;
}

function _buildOfflineMutationInvalidationKeys(
  source: CloudSyncableDatasetSource | undefined,
  sourceType: DatasetSource.ManuallyUploadableSourceType | undefined,
) {
  if (!source || !sourceType) {
    return [DatasetClient.QueryKeys.getAll()];
  }
  return [
    DatasetClient.QueryKeys.getAll(),
    DatasetClient.QueryKeys.getSourceDataset({
      datasetId: source.datasetId,
      sourceType,
    }),
  ];
}

function useOfflineOnlyMutationHandlers() {
  const { t } = useLingui();

  return {
    onSuccess: (updatedSource: DatasetSource.T) => {
      if (DatasetSource.canBeOfflineOnly(updatedSource)) {
        notifySuccess(
          updatedSource.isInCloudStorage
            ? t`Dataset is now synced online`
            : t`Dataset is now offline-only`,
        );
      }
    },
    onError: (error: unknown) => {
      const errorMessage =
        error instanceof Error ? error.message : t`Unknown error`;

      notifyError({
        title: t`Unable to make dataset offline-only`,
        message: errorMessage,
      });
    },
  };
}

function useMakeOfflineOnlyMutation(
  options: Readonly<{
    source: CloudSyncableDatasetSource | undefined;
    sourceType: DatasetSource.ManuallyUploadableSourceType | undefined;
    workspaceId: Workspace.Id;
  }>,
) {
  const { source, sourceType, workspaceId } = options;
  const [pendingDatasetId, setPendingDatasetId] = useState<
    Dataset.Id | undefined
  >(undefined);
  const handlers = useOfflineOnlyMutationHandlers();

  const [makeOfflineOnly, isMutationPending] = useMutation({
    mutationFn: async (target: OfflineOnlyTarget) => {
      setPendingDatasetId(target.source.datasetId);
      try {
        return await _removeDatasetFromCloudStorage({
          ...target,
          workspaceId,
        });
      } finally {
        setPendingDatasetId((current) => {
          return current === target.source.datasetId ? undefined : current;
        });
      }
    },
    queriesToInvalidate: _buildOfflineMutationInvalidationKeys(
      source,
      sourceType,
    ),
    ...handlers,
  });

  return {
    makeOfflineOnly,
    isPendingForSource:
      source !== undefined &&
      isMutationPending &&
      pendingDatasetId === source.datasetId,
  };
}

function useStartCloudUpload(
  options: Readonly<{
    workspaceId: Workspace.Id;
    datasetId: Dataset.Id | undefined;
  }>,
) {
  const { workspaceId, datasetId } = options;
  const [pendingUploadDatasetId, setPendingUploadDatasetId] = useState<
    Dataset.Id | undefined
  >(undefined);

  const startUpload = (
    targetDatasetId: Dataset.Id,
    sourceType: DatasetSource.ManuallyUploadableSourceType,
  ): Promise<void> => {
    setPendingUploadDatasetId(targetDatasetId);
    return DatasetParquetStorageClient.startDatasetUpload({
      workspaceId,
      datasetId: targetDatasetId,
      sourceType,
    })
      .catch(() => {
        // startDatasetUpload already reports the failure to the user.
      })
      .finally(() => {
        setPendingUploadDatasetId((current) => {
          return current === targetDatasetId ? undefined : current;
        });
      });
  };

  return {
    isUploadPending:
      datasetId !== undefined && pendingUploadDatasetId === datasetId,
    startUpload,
  };
}

function useCloudSyncToggleConfirm(
  options: Readonly<{
    isInCloudStorage: boolean;
    isPending: boolean;
    onConfirm: () => unknown;
  }>,
) {
  const { t } = useLingui();
  const offline = useOfflineGate();
  const { isInCloudStorage, isPending, onConfirm } = options;

  const openToggleConfirm = offline.guard(() => {
    if (isPending) {
      return;
    }

    _openCloudSyncConfirmModal({
      isInCloudStorage,
      isPending,
      labels: {
        title: isInCloudStorage
          ? t`Make dataset offline-only?`
          : t`Sync dataset online?`,
        confirm: isInCloudStorage ? t`Make offline-only` : t`Sync online`,
        cancel: t`Cancel`,
      },
      onConfirm,
    });
  });

  return {
    isOfflineBlocked: offline.isBlocked,
    openToggleConfirm,
  };
}

/**
 * Manages whether a manually uploaded dataset is synced online or kept
 * offline-only, returning live status and a confirmation-backed toggle.
 *
 * Called by `DatasetMetaView` to keep `DatasetSyncStatusPill` and
 * `DatasetActionsMenu` in sync; returns `undefined` for sources that cannot be
 * made offline-only.
 */
export function useDatasetCloudSync(
  source: CloudSyncableDatasetSource | undefined,
): DatasetCloudSyncControl | undefined {
  const workspace = useCurrentWorkspace();
  const sourceType = _getCloudSyncSourceType(source);
  const { isUploadPending, startUpload } = useStartCloudUpload({
    workspaceId: workspace.id,
    datasetId: source?.datasetId,
  });
  const { makeOfflineOnly, isPendingForSource: isMakeOfflinePending } =
    useMakeOfflineOnlyMutation({
      source,
      sourceType,
      workspaceId: workspace.id,
    });

  const isInCloudStorage = source?.isInCloudStorage ?? false;
  const isPending = isUploadPending || isMakeOfflinePending;
  const { isOfflineBlocked, openToggleConfirm } = useCloudSyncToggleConfirm({
    isInCloudStorage,
    isPending,
    onConfirm: () => {
      if (!source || !sourceType) {
        return undefined;
      }
      return source.isInCloudStorage
        ? makeOfflineOnly({ source, sourceType })
        : startUpload(source.datasetId, sourceType);
    },
  });

  if (!source || !sourceType) {
    return undefined;
  }

  return {
    status: _getCloudSyncStatus({
      isInCloudStorage,
      isUploadPending,
      isMakeOfflinePending,
    }),
    isInCloudStorage,
    isPending,
    isOfflineBlocked,
    openToggleConfirm,
  };
}
