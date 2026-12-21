import { Callout } from "@avandar/ui";
import { Trans } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import { IconAlertCircle } from "@tabler/icons-react";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import { UntranslatedDetail } from "@/components/UntranslatedDetail/UntranslatedDetail";
import css from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportActions/DatasetImportActions.module.css";
import { ErrorSummary } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportFeedback/ErrorSummary";
import { OnlineStorageAllowedCheckbox } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportFeedback/OnlineStorageAllowedCheckbox/OnlineStorageAllowedCheckbox";
import { getMessageFromError } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/getMessageFromError/getMessageFromError";
import type {
  DatasetImportFormProps,
  DataSourceMetadata,
} from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { DatasetImportCopy } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useDatasetImportCopy";
import type { DatasetImportValidation } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useDatasetImportValidation";
import type { ReactNode } from "react";

/** Inputs accepted by props. */
export type Props = {
  copy: DatasetImportCopy;
  dataSourceMetadata: DataSourceMetadata;
  disableSubmit: boolean | undefined;
  /** Saving writes to storage, so it is unavailable with no connection. */
  isOfflineBlocked: boolean;
  isSavePending: boolean;
  onDataSourceMetadataChange: DatasetImportFormProps["onDataSourceMetadataChange"];
  /** The last save failure, or undefined when none is active. */
  saveError?: Error | undefined;
  validation: DatasetImportValidation;
};

function _SaveErrorAlert({
  copy,
  saveError,
}: Readonly<{
  copy: DatasetImportCopy;
  saveError: Error | undefined;
}>): ReactNode {
  if (saveError === undefined) {
    return null;
  }
  const detail = getMessageFromError(saveError);
  return (
    <Callout.Error
      role="alert"
      icon={<IconAlertCircle size={18} aria-hidden />}
      title={copy.saveErrorTitle}
      titleOrder={4}
      titleSize="sm"
      message={copy.saveErrorMessage}
      messageSize="sm"
    >
      {detail === undefined ? null : <UntranslatedDetail detail={detail} />}
    </Callout.Error>
  );
}

/**
 * The bar that closes the import: where the dataset will live, anything
 * still blocking the save, and the save itself.
 *
 * It sticks to the bottom of the scrolling review so the primary action is
 * reachable from any scroll position. Left in the flow, the button sits two
 * screens below a wide dataset's review.
 */
export function DatasetImportActions({
  copy,
  dataSourceMetadata,
  disableSubmit,
  isOfflineBlocked,
  isSavePending,
  onDataSourceMetadataChange,
  saveError,
  validation,
}: Readonly<Props>): ReactNode {
  return (
    // `data-sticky-action-bar` is what the NUX checklist docks above; see
    // `STICKY_ACTION_BAR_SELECTOR`.
    <div className={css.datasetImportActionsBar} data-sticky-action-bar>
      <Stack gap="sm">
        <ErrorSummary
          isVisible={validation.isFormErrorSummaryVisible}
          items={validation.formErrorSummaryItems}
          title={copy.errorTitle}
          message={copy.errorMessage}
        />
        <_SaveErrorAlert copy={copy} saveError={saveError} />
        <Group gap="md" justify="space-between" align="center" wrap="wrap">
          <OnlineStorageAllowedCheckbox
            dataSourceMetadata={dataSourceMetadata}
            offlineOnlyTitle={copy.offlineOnlyTitle}
            onChange={onDataSourceMetadataChange}
          />
          <OfflineGated>
            <Button
              className={css.datasetImportActionsSaveButton}
              loading={isSavePending}
              type="submit"
              disabled={disableSubmit}
              data-disabled={disableSubmit || isOfflineBlocked || undefined}
              aria-disabled={disableSubmit || isOfflineBlocked}
            >
              <Trans>Save Dataset</Trans>
            </Button>
          </OfflineGated>
        </Group>
      </Stack>
    </div>
  );
}
