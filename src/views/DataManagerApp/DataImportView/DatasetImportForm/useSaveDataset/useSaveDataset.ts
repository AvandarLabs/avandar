import { useMutation } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { match } from "ts-pattern";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getMessageFromError } from "../getMessageFromError/getMessageFromError";
import { getSaveOutcomeFromError } from "../getSaveOutcomeFromError/getSaveOutcomeFromError";
import { makeDatasetImportedPayloadFromSaveResult } from "./makeDatasetImportedPayloadFromSaveResult/makeDatasetImportedPayloadFromSaveResult";
import { saveCsvDataset } from "./saveCsvDataset";
import { saveGoogleSheetsDataset } from "./saveGoogleSheetsDataset";
import { savePdfDataset } from "./savePdfDataset";
import { savePostgresTableDataset } from "./savePostgresTableDataset/savePostgresTableDataset";
import { saveXlsxDataset } from "./saveXlsxDataset";
import { startOriginalFileUploadIfNeeded } from "./startOriginalFileUploadIfNeeded/startOriginalFileUploadIfNeeded";
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CreateSaveDatasetMutationOptions,
  LogDatasetImportedOptions,
  NavigateAfterDatasetSaveOptions,
  SaveDatasetMutationContext,
  SaveDatasetMutationOptions,
  SaveDatasetNotificationCopy,
  SaveDatasetValues,
  UseSaveDatasetOptions,
} from "./useSaveDataset.types";
import type { UseMutationResultTuple } from "@avandar/query-hooks";

export type {
  CsvParseOptions,
  DatasetInsertContext,
  FileParseOptions,
  GoogleSheetsParseOptions,
  PdfParseOptions,
  PostgresTableParseOptions,
  XlsxParseOptions,
} from "./useSaveDataset.types";

function _saveDatasetFromValues(
  options: Readonly<{
    values: SaveDatasetValues;
    workspaceId: Dataset.T["workspaceId"];
  }>,
): Promise<Dataset.T> {
  const { name, description, ...dataSourceMetadata } = options.values;
  const context = {
    datasetDescription: description,
    datasetName: name,
    workspaceId: options.workspaceId,
  };
  return match(dataSourceMetadata)
    .with({ sourceType: "csv_file" }, (payload) => {
      return saveCsvDataset({ context, payload });
    })
    .with({ sourceType: "google_sheets" }, (payload) => {
      return saveGoogleSheetsDataset({ context, payload });
    })
    .with({ sourceType: "xlsx_file" }, (payload) => {
      return saveXlsxDataset({ context, payload });
    })
    .with({ sourceType: "pdf_file" }, (payload) => {
      return savePdfDataset({ context, payload });
    })
    .with({ sourceType: "postgres_table" }, (payload) => {
      return savePostgresTableDataset({ context, payload });
    })
    .exhaustive();
}

function _startDatasetUploadIfAllowed(
  options: Readonly<{
    params: SaveDatasetValues;
    savedDataset: Dataset.T;
    workspaceId: Dataset.T["workspaceId"];
  }>,
): void {
  if (
    options.params.sourceType === "google_sheets" ||
    options.params.sourceType === "postgres_table" ||
    !options.params.onlineStorageAllowed
  ) {
    return;
  }
  void Promise.resolve(
    DatasetParquetStorageClient.startDatasetUpload({
      workspaceId: options.workspaceId,
      datasetId: options.savedDataset.id,
      sourceType: options.params.sourceType,
    }),
  ).catch((error: unknown) => {
    Logger.error(error, {
      devMsg: "Background dataset parquet upload failed",
      datasetId: options.savedDataset.id,
    });
  });
}

/**
 * Kicks off the retained-original upload (e.g. the source PDF a table was
 * extracted from) alongside the parquet upload. Failed original uploads are
 * surfaced via `notifyError` directly since the dataset row is already saved.
 */
function _startOriginalFileUploadIfAllowed(
  options: Readonly<{
    params: SaveDatasetValues;
    savedDataset: Dataset.T;
    workspaceId: Dataset.T["workspaceId"];
  }>,
): void {
  if (
    options.params.sourceType === "google_sheets" ||
    options.params.sourceType === "postgres_table" ||
    !options.params.onlineStorageAllowed
  ) {
    return;
  }
  void startOriginalFileUploadIfNeeded({
    workspaceId: options.workspaceId,
    datasetId: options.savedDataset.id,
    sourceType: options.params.sourceType,
    onlineStorageAllowed: options.params.onlineStorageAllowed,
  }).catch((error: unknown) => {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    notifyError({
      // `i18n._(msg\`...\`)` because this runs outside the hook body.
      title: i18n._(msg`Dataset saved, but its original file failed to upload`),
      message: errorMessage,
    });
  });
}

function _logDatasetImported(
  options: Readonly<LogDatasetImportedOptions>,
): void {
  if (options.isFirstInWorkspace === undefined) {
    return;
  }
  void AnalyticsClient.logEvent({
    event: "dataset.imported",
    workspaceId: options.workspaceId,
    app: "data_sources",
    payload: makeDatasetImportedPayloadFromSaveResult({
      datasetId: options.savedDataset.id,
      source: options.params,
      isFirstInWorkspace: options.isFirstInWorkspace,
    }),
  });
}

function _navigateAfterDatasetSave(
  options: Readonly<NavigateAfterDatasetSaveOptions>,
): void {
  options.onAfterSave?.(options.savedDataset);
  if (options.onSaveSuccess) {
    options.onSaveSuccess(options.savedDataset);
    return;
  }
  options.navigate(
    AppLinks.dataManagerDatasetView({
      workspaceSlug: options.workspaceSlug,
      datasetId: options.savedDataset.id,
      datasetName: options.savedDataset.name,
    }),
  );
}

function _notifyDatasetSaveSuccess(
  options: Readonly<{
    copy: SaveDatasetNotificationCopy;
    savedDataset: Dataset.T;
  }>,
): void {
  notifySuccess({
    title: options.copy.successTitle,
    message: options.copy.buildSuccessMessage(options.savedDataset.name),
  });
}

function _notifyDatasetSaveError(
  options: Readonly<{
    copy: SaveDatasetNotificationCopy;
    detail: string | undefined;
  }>,
): void {
  notifyError({
    title: options.copy.errorTitle,
    message: options.copy.errorMessage,
    detail: options.detail,
  });
}

function _runSaveDatasetSideEffects(input: {
  options: Readonly<CreateSaveDatasetMutationOptions>;
  savedDataset: Dataset.T;
  params: SaveDatasetValues;
  mutationContext: SaveDatasetMutationContext | undefined;
}): void {
  const { options, savedDataset, params, mutationContext } = input;
  _notifyDatasetSaveSuccess({ copy: options.notificationCopy, savedDataset });
  _startDatasetUploadIfAllowed({
    params,
    savedDataset,
    workspaceId: options.workspaceId,
  });
  _startOriginalFileUploadIfAllowed({
    params,
    savedDataset,
    workspaceId: options.workspaceId,
  });
  _logDatasetImported({
    isFirstInWorkspace: mutationContext?.isFirstInWorkspace,
    params,
    savedDataset,
    workspaceId: options.workspaceId,
  });
  _navigateAfterDatasetSave({ ...options, savedDataset });
}

function _getDatasetListQueryKeys(): QueryKey[] {
  return [
    DatasetClient.QueryKeys.getAll(),
    DatasetColumnClient.QueryKeys.getAll(),
  ];
}

function _refreshDatasetLists(queryClient: QueryClient): void {
  _getDatasetListQueryKeys().forEach((queryKey) => {
    void queryClient.invalidateQueries({ queryKey });
  });
}

function _createSaveDatasetMutationOptions(
  options: Readonly<CreateSaveDatasetMutationOptions>,
): SaveDatasetMutationOptions {
  return {
    queriesToInvalidate: _getDatasetListQueryKeys(),
    onMutate: () => {
      return {
        isFirstInWorkspace:
          options.workspaceDatasets === undefined
            ? undefined
            : options.workspaceDatasets.length === 0,
      };
    },
    mutationFn: (values) => {
      return _saveDatasetFromValues({
        values,
        workspaceId: options.workspaceId,
      });
    },
    onSuccess: async (savedDataset, params, mutationContext) => {
      _runSaveDatasetSideEffects({
        options,
        savedDataset,
        params,
        mutationContext,
      });
    },
    onError: (error, variables, _mutationContext, { client }) => {
      Logger.error(error, {
        devMsg: "Saving dataset failed",
        sourceType: variables.sourceType,
      });
      if (getSaveOutcomeFromError(error) === "unknown") {
        // The server may hold the dataset. A cached list without it would let
        // `useSyncLocalDatasets` delete its local rows as leftovers.
        _refreshDatasetLists(client);
      }
      _notifyDatasetSaveError({
        copy: options.notificationCopy,
        detail: getMessageFromError(error),
      });
    },
  };
}

/** Save an imported dataset and run its post-save side effects. */
export function useSaveDataset(
  options: Readonly<UseSaveDatasetOptions> = {},
): UseMutationResultTuple<
  Dataset.T,
  SaveDatasetValues,
  Error,
  SaveDatasetMutationContext
> {
  const { t } = useLingui();
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  const [workspaceDatasets] = DatasetClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );
  return useMutation(
    _createSaveDatasetMutationOptions({
      navigate,
      notificationCopy: {
        buildSuccessMessage: (datasetName) => {
          return t`Dataset "${datasetName}" saved successfully`;
        },
        errorMessage: t`An error occurred while saving the dataset`,
        errorTitle: t`Error saving dataset`,
        successTitle: t`Dataset saved`,
      },
      onAfterSave: options.onAfterSave,
      onSaveSuccess: options.onSaveSuccess,
      workspaceDatasets,
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
    }),
  );
}
