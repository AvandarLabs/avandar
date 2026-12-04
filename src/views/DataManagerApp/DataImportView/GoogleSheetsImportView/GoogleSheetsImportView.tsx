import { Box, Stack } from "@mantine/core";
import { DatasetImportForm } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm";
import { GoogleSheetsConnectorRow } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/GoogleSheetsConnectorRow/GoogleSheetsConnectorRow";
import { GoogleSheetsTabPicker } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/GoogleSheetsTabPicker";
import { useLoadGoogleSheet } from "@/views/DataManagerApp/DataImportView/GoogleSheetsImportView/useLoadGoogleSheet/useLoadGoogleSheet";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GoogleSheetsDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { BoxProps } from "@mantine/core";

type Props = BoxProps & {
  /**
   * When set, this callback is invoked with the newly saved dataset instead
   * of the default navigation to the dataset detail page.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/**
 * Google Sheets picker plus the dataset import form after a sheet is sniffed.
 *
 * The available services read as a list of rows rather than as loose text and
 * buttons, so a second connector is a second row instead of a second layout.
 */
export function GoogleSheetsImportView({
  onSaveSuccess,
  ...props
}: Props): JSX.Element {
  const googleSheetLoad = useLoadGoogleSheet();
  const { pickedSheet, previewRows, dataSourceMetadata } = googleSheetLoad;

  return (
    <Box {...props}>
      <Stack gap="xl">
        <Stack gap="sm">
          <GoogleSheetsConnectorRow
            onGoogleSheetPicked={googleSheetLoad.onGoogleSheetPicked}
            onPickerCancel={googleSheetLoad.onPickerCancel}
          />
          <GoogleSheetsTabPicker googleSheetLoad={googleSheetLoad} />
        </Stack>

        {previewRows && dataSourceMetadata && pickedSheet ? (
          <DatasetImportForm
            key={dataSourceMetadata.datasetLoadResult.id}
            initialDatasetName={
              dataSourceMetadata.datasetLoadResult.spreadsheetName
            }
            rows={previewRows}
            dataSourceMetadata={dataSourceMetadata}
            parseOptions={dataSourceMetadata.parseOptions}
            onSaveSuccess={onSaveSuccess}
            onDataSourceMetadataChange={(metadata) => {
              googleSheetLoad.setDataSourceMetadata(
                metadata as GoogleSheetsDataSourceMetadata,
              );
            }}
            isProcessing={googleSheetLoad.isLoadingSheet}
            onRequestDataReparse={googleSheetLoad.onRequestDataReparse}
          />
        ) : null}
      </Stack>
    </Box>
  );
}
