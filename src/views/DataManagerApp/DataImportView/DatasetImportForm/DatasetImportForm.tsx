import { Trans, useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useMemo } from "react";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { useOfflineGate } from "@/lib/hooks/browser/useOfflineGate/useOfflineGate";
import { DatasetImportActions } from "./DatasetImportActions/DatasetImportActions";
import { DatasetImportFeedback } from "./DatasetImportFeedback/DatasetImportFeedback";
import { DatasetImportFields } from "./DatasetImportFields";
import { isPdfAwaitingSelection } from "./isPdfAwaitingSelection";
import { useDatasetImportCopy } from "./useDatasetImportCopy";
import { useDatasetImportValidation } from "./useDatasetImportValidation";
import { useImportedColumns } from "./useImportedColumns/useImportedColumns";
import { useSaveDataset } from "./useSaveDataset/useSaveDataset";
import type { Props as DatasetImportActionsProps } from "./DatasetImportActions/DatasetImportActions";
import type { DatasetImportFeedbackProps } from "./DatasetImportFeedback/DatasetImportFeedback";
import type { DatasetImportFieldsProps } from "./DatasetImportFields";
import type { DatasetImportFormProps } from "./DatasetImportForm.types";
import type { FormEventHandler, ReactNode } from "react";

/**
 * Everything `DatasetImportForm` needs from its props. The two props it never
 * reads (`showOnlineStorageAllowed`, whose job the source type already
 * answers, and `parseOptions`, which arrives inside `dataSourceMetadata`) are
 * omitted so the state hook cannot start depending on them by accident.
 */
type DatasetImportFormStateOptions = Omit<
  DatasetImportFormProps,
  "showOnlineStorageAllowed" | "parseOptions"
>;

type DatasetImportFormState = {
  actionProps: DatasetImportActionsProps;
  feedbackProps: DatasetImportFeedbackProps;
  fieldProps: DatasetImportFieldsProps;
  onSubmit: FormEventHandler<HTMLFormElement>;
};

function useDatasetImportFieldProps(
  validation: ReturnType<typeof useDatasetImportValidation>,
): DatasetImportFieldsProps {
  const { t } = useLingui();
  return {
    ...validation,
    nameLabel: t`Dataset name`,
    namePlaceholder: t`Enter a name for this dataset`,
    descriptionLabel: t`Description`,
    descriptionPlaceholder: t`What is in this dataset?`,
  };
}

type BuildActionPropsInput = {
  options: Readonly<DatasetImportFormStateOptions>;
  copy: ReturnType<typeof useDatasetImportCopy>;
  isOfflineBlocked: boolean;
  isSavePending: boolean;
  saveError: Error | undefined;
  validation: ReturnType<typeof useDatasetImportValidation>;
};

function _buildActionProps(
  input: BuildActionPropsInput,
): DatasetImportActionsProps {
  const { options } = input;
  return {
    copy: input.copy,
    dataSourceMetadata: options.dataSourceMetadata,
    // Saving a PDF with no region picked would write an empty dataset.
    disableSubmit:
      options.disableSubmit ||
      isPdfAwaitingSelection(options.dataSourceMetadata),
    isOfflineBlocked: input.isOfflineBlocked,
    isSavePending: input.isSavePending,
    onDataSourceMetadataChange: options.onDataSourceMetadataChange,
    saveError: input.saveError,
    validation: input.validation,
  };
}

type BuildFeedbackPropsInput = {
  columns: ReturnType<typeof useImportedColumns>;
  copy: ReturnType<typeof useDatasetImportCopy>;
  options: Readonly<DatasetImportFormStateOptions>;
  previewRows: DatasetImportFeedbackProps["previewRows"];
  resetSaveError: () => void;
};

function _buildFeedbackProps(
  input: Readonly<BuildFeedbackPropsInput>,
): DatasetImportFeedbackProps {
  const { options } = input;
  return {
    columns: input.columns,
    copy: input.copy,
    dataSourceMetadata: options.dataSourceMetadata,
    isProcessing: options.isProcessing ?? false,
    onDataSourceMetadataChange: options.onDataSourceMetadataChange,
    onRequestDataReparse: (parseOptions) => {
      input.resetSaveError();
      options.onRequestDataReparse(parseOptions);
    },
    previewRows: input.previewRows,
    sourceFile: options.sourceFile,
  };
}

type BuildSubmitHandlerInput = {
  dataSourceMetadata: DatasetImportFormStateOptions["dataSourceMetadata"];
  offlineGuard: ReturnType<typeof useOfflineGate>["guard"];
  resetSaveError: () => void;
  saveDataset: ReturnType<typeof useSaveDataset>[0];
  validation: ReturnType<typeof useDatasetImportValidation>;
};

function _buildSubmitHandler(
  input: Readonly<BuildSubmitHandlerInput>,
): FormEventHandler<HTMLFormElement> {
  return input.validation.form.onSubmit(
    input.offlineGuard((values) => {
      input.resetSaveError();
      input.saveDataset({ ...values, ...input.dataSourceMetadata });
    }),
    (errors) => {
      input.resetSaveError();
      input.validation.onValidationFailure(errors);
    },
  );
}

function _buildResetSaveError(
  saveMutation: Readonly<
    Pick<ReturnType<typeof useSaveDataset>[2], "error" | "isPending" | "reset">
  >,
): () => void {
  return () => {
    // Only reset a settled error: resetting a pending mutation detaches the
    // observer without cancelling the save, clearing loading state and
    // dropping any error the in-flight save later produces.
    if (!saveMutation.isPending && saveMutation.error !== null) {
      saveMutation.reset();
    }
  };
}

function useDatasetImportFormState(
  options: Readonly<DatasetImportFormStateOptions>,
): DatasetImportFormState {
  const validation = useDatasetImportValidation(options.initialDatasetName);
  const fieldProps = useDatasetImportFieldProps(validation);
  const columns = useImportedColumns(options.dataSourceMetadata);
  const [saveDataset, isSavePending, saveMutation] = useSaveDataset({
    onAfterSave: options.onAfterSave,
    onSaveSuccess: options.onSaveSuccess,
  });
  const offline = useOfflineGate();
  const previewRows = useMemo(() => {
    return options.rows.slice(0, GlobalAppConfig.dataManagerApp.maxPreviewRows);
  }, [options.rows]);
  const copy = useDatasetImportCopy({
    numColumns: columns.length,
    numPreviewRows: previewRows.length,
  });
  const resetSaveError = _buildResetSaveError(saveMutation);

  return {
    fieldProps,
    feedbackProps: _buildFeedbackProps({
      columns,
      copy,
      options,
      previewRows,
      resetSaveError,
    }),
    onSubmit: _buildSubmitHandler({
      dataSourceMetadata: options.dataSourceMetadata,
      offlineGuard: offline.guard,
      resetSaveError,
      saveDataset,
      validation,
    }),
    actionProps: _buildActionProps({
      options,
      copy,
      isOfflineBlocked: offline.isBlocked,
      isSavePending,
      saveError: saveMutation.error ?? undefined,
      validation,
    }),
  };
}

/**
 * This is the common form that shows up after a user has uploaded or connected
 * a data source. This is where the user can adjust settings, re-connect or
 * re-parse the data, preview the data, and (ultimately) finally save the
 * data source to their workspace.
 *
 * It reads top to bottom as the decision it is: name the thing, check what
 * came out of the file, then keep it. The evidence sections carry no chrome
 * of their own beyond a ruled heading, so the preview grid and the column
 * table get the full width of the view.
 */
export function DatasetImportForm({
  rows,
  initialDatasetName,
  disableSubmit,
  onRequestDataReparse,
  isProcessing,
  onDataSourceMetadataChange,
  dataSourceMetadata,
  onAfterSave,
  onSaveSuccess,
  sourceFile,
}: Readonly<DatasetImportFormProps>): ReactNode {
  const state = useDatasetImportFormState({
    rows,
    initialDatasetName,
    disableSubmit,
    onRequestDataReparse,
    isProcessing,
    onDataSourceMetadataChange,
    dataSourceMetadata,
    onAfterSave,
    onSaveSuccess,
    sourceFile,
  });

  return (
    <form
      {...NuxAnchors.props(NuxAnchors.ids.datasetImportForm)}
      onSubmit={state.onSubmit}
    >
      <Stack gap="xl">
        <AppViewSection title={<Trans>Dataset details</Trans>}>
          <DatasetImportFields {...state.fieldProps} />
        </AppViewSection>
        <DatasetImportFeedback {...state.feedbackProps} />
        <DatasetImportActions {...state.actionProps} />
      </Stack>
    </form>
  );
}
