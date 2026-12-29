import { useMutation } from "@avandar/query-hooks";
import { DangerousActionButton } from "@avandar/ui";
import { assertIsDefined, MIMEType, where } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Card, FileButton, Group, Stack, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconUpload } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { getXlsxImportErrorCopy } from "@/clients/datasets/getXlsxImportErrorCopy";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { CsvFileDatasetClient } from "@/clients/datasets/source-datasets/CsvFileDatasetClient";
import { XlsxFileDatasetClient } from "@/clients/datasets/source-datasets/XlsxFileDatasetClient";
import { DatasetPreviewBlock } from "@/components/DatasetPreviewBlock/DatasetPreviewBlock";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UserId } from "$/models/User/User.types";

type Props = {
  dataset: Dataset.T;
};

async function _resyncCsvDataset(options: {
  file: File;
  dataset: Dataset.T;
  userId: UserId;
}): Promise<void> {
  const { file, dataset, userId } = options;
  const csvParseOptions = await CsvFileDatasetClient.getOne(
    where("dataset_id", "eq", dataset.id),
  );
  assertIsDefined(
    csvParseOptions,
    `CSV parse options could not be found for dataset (ID: ${dataset.id})`,
  );
  await LocalDatasetClient.startCsvImport({
    datasetId: dataset.id,
    workspaceId: dataset.workspaceId,
    userId,
    file,
    parseOptions: {
      numRowsToSkip: csvParseOptions.rowsToSkip,
      delimiter: csvParseOptions.delimiter,
    },
  });
}

async function _resyncXlsxDataset(options: {
  file: File;
  dataset: Dataset.T;
  userId: UserId;
}): Promise<void> {
  const { file, dataset, userId } = options;
  const xlsxParseOptions = await XlsxFileDatasetClient.getOne(
    where("dataset_id", "eq", dataset.id),
  );
  assertIsDefined(
    xlsxParseOptions,
    `Excel parse options could not be found for dataset (ID: ${dataset.id})`,
  );
  await LocalDatasetClient.startXlsxImport({
    requireReady: true,
    datasetId: dataset.id,
    workspaceId: dataset.workspaceId,
    userId,
    file,
    parseOptions: {
      sheet: xlsxParseOptions.sheetName,
      hasHeader: xlsxParseOptions.hasHeader,
      rowsToSkip: xlsxParseOptions.rowsToSkip,
    },
  });
}

type UploadControlConfig = {
  acceptMimeTypes: string;
  uploadButtonLabel: string;
};

function useUploadControlConfig(
  sourceType: Dataset.T["sourceType"],
): UploadControlConfig {
  const { t } = useLingui();
  return match(sourceType)
    .with("csv_file", () => {
      return {
        acceptMimeTypes: MIMEType.TEXT_CSV,
        uploadButtonLabel: t`Upload CSV`,
      };
    })
    .with("xlsx_file", () => {
      return {
        acceptMimeTypes: [
          MIMEType.APPLICATION_OPENXML_EXCEL,
          MIMEType.APPLICATION_MS_EXCEL,
        ].join(","),
        uploadButtonLabel: t`Upload Excel`,
      };
    })
    .otherwise(() => {
      return {
        acceptMimeTypes: MIMEType.TEXT_CSV,
        uploadButtonLabel: t`Upload file`,
      };
    });
}

/**
 * The delete mutation of a dataset that needs a resync. A refused delete shows
 * one translated message, and any other failure shows a generic one.
 */
function useDeleteDataset(): ReturnType<typeof DatasetClient.useFullDelete> {
  const { t } = useLingui();
  const notifyDeleteError = useNotifyDatasetDeleteError({
    onOtherError: (error) => {
      Logger.error("Failed to delete dataset", error);
      notifyError(t`Failed to delete dataset`);
    },
  });
  return DatasetClient.useFullDelete({
    queryToRefetch: DatasetClient.QueryKeys.getAll(),
    onError: notifyDeleteError,
  });
}

function useDeleteLocalDataset(): ReturnType<
  typeof useMutation<void, Dataset.Id>
>[0] {
  const [deleteDatasetLocally] = useMutation({
    queryToRefetch: ["missing-datasets"],
    mutationFn: async (datasetId: Dataset.Id) => {
      // Go through `dropLocalDataset` rather than deleting the row directly:
      // it is the one place that knows a retained original (e.g. a PDF) must
      // survive a cache invalidation, since for an offline-only dataset those
      // bytes are the only copy in existence.
      await LocalDatasetClient.dropLocalDataset({ datasetId });
    },
  });
  return deleteDatasetLocally;
}

function useOpenResyncPreviewModal(dataset: Dataset.T): () => Promise<void> {
  const { t } = useLingui();
  const deleteDatasetLocally = useDeleteLocalDataset();

  return async () => {
    const datasetColumns = await DatasetColumnClient.getAll(
      where("dataset_id", "eq", dataset.id),
    );
    const previewData = await DatasetQueryClient.getPreviewData({
      datasetId: dataset.id,
      numRows: 100,
      workspaceId: dataset.workspaceId,
    });
    const confirmationModalId = modals.openConfirmModal({
      title: t`Previewing data for ${dataset.name}`,
      size: "70%",
      children: (
        <Stack>
          <Text>
            <Trans>
              Please take a look at the data and make sure it is correct. Once
              you confirm, the dataset will be synced with this data.
            </Trans>
          </Text>
          <DatasetPreviewBlock
            previewRows={previewData}
            columns={datasetColumns}
          />
        </Stack>
      ),
      labels: { confirm: t`Confirm`, cancel: t`Back` },
      confirmProps: { color: "primary" },
      onConfirm: async () => {
        modals.close(confirmationModalId);
      },
      closeOnCancel: false,
      onCancel: async () => {
        await deleteDatasetLocally.async(dataset.id);
        modals.close(confirmationModalId);
      },
    });
  };
}

function useResyncDataset(
  dataset: Dataset.T,
): readonly [(file: File) => void, boolean] {
  const { t, i18n } = useLingui();
  const user = useCurrentUser();
  const openResyncPreviewModal = useOpenResyncPreviewModal(dataset);
  const [resyncDataset, isResyncing] = useMutation({
    queryToRefetch: ["missing-datasets"],
    mutationFn: async (file: File) => {
      const userId = user!.id as UserId;
      await match(dataset.sourceType)
        .with("csv_file", async () => {
          await _resyncCsvDataset({ file, dataset, userId });
        })
        .with("xlsx_file", async () => {
          await _resyncXlsxDataset({ file, dataset, userId });
        })
        .otherwise(() => {
          throw new Error(
            `Resync is not supported for dataset source type ` +
              `'${dataset.sourceType}'`,
          );
        });
    },
    onError: async (error) => {
      notifyError(
        dataset.sourceType === "xlsx_file"
          ? getXlsxImportErrorCopy({ error, i18n })
          : t`Dataset did not match the expected schema`,
      );
      Logger.error("Failed to load dataset", error);
    },
    onSuccess: async () => {
      notifySuccess(t`Dataset loaded successfully`);
      await openResyncPreviewModal();
    },
  });
  return [resyncDataset, isResyncing];
}

type DeleteDatasetConfirmModalProps = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => Promise<void>;
};

function useDeleteConfirmModalProps(dataset: Dataset.T): {
  isDeleting: boolean;
  confirmModalProps: DeleteDatasetConfirmModalProps;
} {
  const { t } = useLingui();
  const [deleteDataset, isDeleting] = useDeleteDataset();
  return {
    isDeleting,
    confirmModalProps: {
      title: t`Delete Dataset`,
      message: t`Are you sure you want to delete this dataset? This action cannot be undone.`,
      confirmLabel: t`Delete`,
      cancelLabel: t`Keep Dataset`,
      onConfirm: async () => {
        try {
          await deleteDataset.async({ id: dataset.id });
          notifySuccess(t`Dataset deleted successfully`);
        } catch {
          // The mutation's `onError` already told the user.
        }
      },
    },
  };
}

/**
 * A card component for displaying a single dataset that needs to be re-synced
 * because its local data is missing.
 *
 * When a file is selected for upload, we will process the file using the
 * stored parsing options and the dataset columns from the backend.
 * - If the parsing passes, then we will load this data into DuckDB as the
 * new local raw data.
 * - If the parsing fails, then we will display an error to the user.
 */
export function ResyncDatasetCard({ dataset }: Props): JSX.Element {
  const { t } = useLingui();
  const { isDeleting, confirmModalProps } = useDeleteConfirmModalProps(dataset);
  const [resyncDataset, isResyncing] = useResyncDataset(dataset);
  const { acceptMimeTypes, uploadButtonLabel } = useUploadControlConfig(
    dataset.sourceType,
  );

  return (
    <Card withBorder shadow="sm" w="100%" pb="0">
      <Card.Section withBorder px="md" py="xs">
        <Text fw={700} key={dataset.id}>
          {dataset.name}
        </Text>
      </Card.Section>
      <Group justify="space-around" py="md">
        <FileButton
          accept={acceptMimeTypes}
          onChange={(file) => {
            if (file) {
              resyncDataset(file);
            }
          }}
        >
          {(props) => {
            return (
              <Button
                loading={isResyncing}
                leftSection={<IconUpload size="1rem" />}
                {...props}
              >
                {uploadButtonLabel}
              </Button>
            );
          }}
        </FileButton>
        <DangerousActionButton
          label={t`Delete dataset`}
          loading={isDeleting}
          confirmModalProps={confirmModalProps}
        />
      </Group>
    </Card>
  );
}
