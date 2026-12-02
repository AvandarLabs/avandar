import { Box, Stack, type BoxProps } from "@mantine/core";
import { DatasetImportForm } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm";
import { PostgresConnectorAccordion } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/PostgresConnectorAccordion";
import { useLoadPostgresTable } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

type Props = BoxProps & {
  /**
   * When set, this callback is invoked with the newly saved dataset instead
   * of the default navigation to the dataset detail page.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/**
 * Postgres import flow: connects or selects a workspace database, picks a table
 * or view to preview, and renders `DatasetImportForm` once sniffed so the user
 * can save it as a dataset. Rendered by `DataImportTabs` in the Connectors tab.
 */
export function PostgresConnectorImportView({
  onSaveSuccess,
  ...props
}: Readonly<Props>): JSX.Element {
  const load = useLoadPostgresTable();

  return (
    <Box {...props}>
      <Stack gap="xl">
        <PostgresConnectorAccordion load={load} />

        {load.previewRows && load.dataSourceMetadata ? (
          <DatasetImportForm
            key={load.dataSourceMetadata.datasetLoadResult.datasetId}
            initialDatasetName={
              load.dataSourceMetadata.datasetLoadResult.tableName
            }
            rows={load.previewRows}
            dataSourceMetadata={load.dataSourceMetadata}
            parseOptions={load.dataSourceMetadata.parseOptions}
            onSaveSuccess={onSaveSuccess}
            onDataSourceMetadataChange={(metadata) => {
              if (metadata.sourceType !== "postgres_table") {
                return;
              }
              load.setDataSourceMetadata(metadata);
            }}
            isProcessing={load.isLoadingPostgresTable}
            onRequestDataReparse={load.onRequestDataReparse}
          />
        ) : null}
      </Stack>
    </Box>
  );
}
