import { useState } from "react";
import { PdfParseControls } from "../PdfParseControls/PdfParseControls";
import { useSaveDataset } from "../useSaveDataset/useSaveDataset";
import type {
  DataSourceMetadata,
  PdfDataSourceMetadata,
} from "../DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  initialMetadata: PdfDataSourceMetadata;
  onRequestDataReparse: () => void;
};

/**
 * Stands in for the import form: owns the metadata the way
 * `useLoadManualUploadFile` does, and saves exactly what it currently holds.
 */
export function ReviewAndSaveHarness({
  initialMetadata,
  onRequestDataReparse,
}: Props): ReactNode {
  const [metadata, setMetadata] =
    useState<PdfDataSourceMetadata>(initialMetadata);
  const [saveDataset] = useSaveDataset();
  return (
    <>
      <PdfParseControls
        sourceFile={new File([], "report.pdf", { type: "application/pdf" })}
        metadata={metadata}
        onDataSourceMetadataChange={(nextMetadata: DataSourceMetadata) => {
          if (nextMetadata.sourceType === "pdf_file") {
            setMetadata(nextMetadata);
          }
        }}
        onRequestDataReparse={onRequestDataReparse}
      />
      <button
        type="button"
        onClick={() => {
          saveDataset({ name: "Report", description: "", ...metadata });
        }}
      >
        save dataset
      </button>
    </>
  );
}
