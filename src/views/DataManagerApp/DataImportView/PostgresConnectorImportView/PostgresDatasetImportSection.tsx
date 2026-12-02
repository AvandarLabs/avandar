import { DatasetImportForm } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PostgresTableLoad } from "@/views/DataManagerApp/DataImportView/PostgresConnectorImportView/useLoadPostgresTable/useLoadPostgresTable";
import type { ReactNode } from "react";

type Props = {
  load: PostgresTableLoad;
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/** Renders DatasetImportForm once a Postgres table preview is ready. */
export function PostgresDatasetImportSection({
  load,
  onSaveSuccess,
}: Props): ReactNode {
  if (!load.previewRows || !load.dataSourceMetadata) {
    return null;
  }

  return (
    <DatasetImportForm
      key={load.dataSourceMetadata.datasetLoadResult.datasetId}
      initialDatasetName={load.dataSourceMetadata.datasetLoadResult.tableName}
      rows={load.previewRows}
      dataSourceMetadata={load.dataSourceMetadata}
      parseOptions={load.dataSourceMetadata.parseOptions}
      onSaveSuccess={onSaveSuccess}
      onDataSourceMetadataChange={(metadata) => {
        if (metadata.sourceType === "postgres_table") {
          load.setDataSourceMetadata(metadata);
        }
      }}
      isProcessing={load.isLoadingPostgresTable}
      onRequestDataReparse={load.onRequestDataReparse}
    />
  );
}
