import { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { DatasetImportForm } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ManualUploadDataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { ManualUploadParse } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useManualUploadParse/useManualUploadParse";
import type { ReactNode } from "react";

type Props = {
  uploadedFile: File;
  previewRows: UnknownRow[];
  dataSourceMetadata: ManualUploadDataSourceMetadata;
  manualUpload: ManualUploadParse;
  onAfterSave?: () => void;
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/** Renders DatasetImportForm once a manually uploaded file has been sniffed. */
export function ManualUploadImportSection({
  uploadedFile,
  previewRows,
  dataSourceMetadata,
  manualUpload,
  onAfterSave,
  onSaveSuccess,
}: Props): ReactNode {
  return (
    <DatasetImportForm
      key={dataSourceMetadata.datasetLoadResult.id}
      initialDatasetName={uploadedFile.name}
      sourceFile={uploadedFile}
      rows={previewRows}
      dataSourceMetadata={dataSourceMetadata}
      parseOptions={dataSourceMetadata.parseOptions}
      onSaveSuccess={onSaveSuccess}
      protectSave={
        dataSourceMetadata.sourceType === "xlsx_file"
          ? () => {
              return manualUpload.protectSave(
                dataSourceMetadata.datasetLoadResult.datasetId,
              );
            }
          : undefined
      }
      onDataSourceMetadataChange={(metadata) => {
        if (DatasetSource.isManuallyUploadable(metadata)) {
          manualUpload.setDataSourceMetadata(metadata);
        }
      }}
      isProcessing={manualUpload.isReparsePending}
      disableSubmit={
        manualUpload.isLoadingFile || manualUpload.isReparsePending
      }
      onAfterSave={(savedDataset) => {
        manualUpload.markSaved(savedDataset.id);
        NuxEvents.emit("dataset.saved", { datasetId: savedDataset.id });
        onAfterSave?.();
      }}
      onRequestDataReparse={manualUpload.onRequestDataReparse}
    />
  );
}
