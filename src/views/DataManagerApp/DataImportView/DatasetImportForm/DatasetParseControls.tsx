import { CsvParseControls } from "./CsvParseControls";
import { GoogleSheetsParseControls } from "./GoogleSheetsParseControls";
import { PdfParseControls } from "./PdfParseControls/PdfParseControls";
import { XlsxParseControls } from "./XlsxParseControls";
import type { DataSourceMetadata } from "./DatasetImportForm.types";
import type { FileParseOptions } from "./useSaveDataset/useSaveDataset";

type Props = {
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
  /**
   * Only a PDF needs this: its parse options are chosen on the rendered
   * page, so the controls have to be able to render it.
   */
  sourceFile?: File;
  /**
   * A PDF re-extracts as soon as a region changes, rather than waiting for
   * the "Process data again" button the other sources use.
   */
  onRequestDataReparse: (parseOptions: FileParseOptions) => void;
} & DataSourceMetadata;

export function DatasetParseControls(props: Props): JSX.Element {
  const {
    onDataSourceMetadataChange,
    sourceFile,
    onRequestDataReparse,
    ...metadata
  } = props;

  switch (metadata.sourceType) {
    case "csv_file":
      return (
        <CsvParseControls
          metadata={metadata}
          onDataSourceMetadataChange={onDataSourceMetadataChange}
        />
      );
    case "xlsx_file":
      return (
        <XlsxParseControls
          metadata={metadata}
          onDataSourceMetadataChange={onDataSourceMetadataChange}
        />
      );
    case "pdf_file":
      return sourceFile ? (
        <PdfParseControls
          sourceFile={sourceFile}
          metadata={metadata}
          onDataSourceMetadataChange={onDataSourceMetadataChange}
          onRequestDataReparse={onRequestDataReparse}
        />
      ) : (
        <></>
      );
    case "google_sheets":
      return (
        <GoogleSheetsParseControls
          metadata={metadata}
          onDataSourceMetadataChange={onDataSourceMetadataChange}
        />
      );
    case "postgres_table":
      return <></>;
  }
}
