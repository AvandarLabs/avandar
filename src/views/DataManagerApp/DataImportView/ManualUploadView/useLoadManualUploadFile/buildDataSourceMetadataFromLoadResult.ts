import { match } from "ts-pattern";
import type { ManualUploadDataSourceMetadata } from "../../DatasetImportForm/DatasetImportForm.types";
import type {
  CsvFileLoadResult,
  FileLoadResult,
  LoadAndParseFileOptions,
  PdfFileLoadResult,
  XlsxFileLoadResult,
} from "./useLoadManualUploadFile";

function _buildCsvMetadata({
  csvLoadResult,
  file,
  loadAndParseOptions,
}: {
  csvLoadResult: CsvFileLoadResult;
  file: File;
  loadAndParseOptions?: LoadAndParseFileOptions;
}): ManualUploadDataSourceMetadata {
  const csvParseRequest =
    loadAndParseOptions?.type === "csv_file" ? loadAndParseOptions : undefined;
  return {
    sourceType: "csv_file",
    onlineStorageAllowed: true,
    sizeInBytes: file.size,
    datasetLoadResult: csvLoadResult,
    parseOptions: {
      type: "csv_file",
      numRowsToSkip:
        csvParseRequest?.numRowsToSkip ?? csvLoadResult.csvSniff.SkipRows,
      delimiter: csvParseRequest?.delimiter ?? csvLoadResult.csvSniff.Delimiter,
    },
  };
}

function _buildXlsxMetadata({
  xlsxLoadResult,
  file,
  loadAndParseOptions,
}: {
  xlsxLoadResult: XlsxFileLoadResult;
  file: File;
  loadAndParseOptions?: LoadAndParseFileOptions;
}): ManualUploadDataSourceMetadata {
  const xlsxRequest =
    loadAndParseOptions?.type === "xlsx_file" ? loadAndParseOptions : undefined;
  const defaultSheetName =
    xlsxLoadResult.availableSheetNames.length === 1
      ? xlsxLoadResult.availableSheetNames[0]
      : xlsxLoadResult.sheet;
  return {
    sourceType: "xlsx_file",
    onlineStorageAllowed: true,
    sizeInBytes: file.size,
    datasetLoadResult: xlsxLoadResult,
    parseOptions: {
      type: "xlsx_file",
      sheetName: xlsxRequest?.sheetName ?? defaultSheetName,
      hasHeader: xlsxRequest?.hasHeader ?? true,
      numRowsToSkip: xlsxRequest?.numRowsToSkip ?? 0,
      dateFormat: xlsxRequest?.dateFormat ?? null,
      timestampFormat: xlsxRequest?.timestampFormat ?? null,
    },
  };
}

function _buildPdfMetadata({
  pdfLoadResult,
  file,
  loadAndParseOptions,
}: {
  pdfLoadResult: PdfFileLoadResult;
  file: File;
  loadAndParseOptions?: LoadAndParseFileOptions;
}): ManualUploadDataSourceMetadata {
  const pdfRequest =
    loadAndParseOptions?.type === "pdf_file" ? loadAndParseOptions : undefined;
  return {
    sourceType: "pdf_file",
    onlineStorageAllowed: true,
    sizeInBytes: file.size,
    datasetLoadResult: pdfLoadResult,
    parseOptions: {
      type: "pdf_file",
      // Use the load result's resolved regions and outputMode rather than the
      // request's placeholders so resolved choices stick on every extraction.
      regions: pdfLoadResult.regions,
      pageRange: pdfRequest?.pageRange,
      outputMode: pdfLoadResult.outputMode ?? pdfRequest?.outputMode,
      isOutputModeUserChosen: pdfRequest?.isOutputModeUserChosen,
      llmModel: pdfRequest?.llmModel,
    },
  };
}

/** Converts a parsed manual file into its source metadata. */
export function buildDataSourceMetadataFromLoadResult({
  loadResult,
  file,
  loadAndParseOptions,
}: {
  loadResult: FileLoadResult;
  file: File;
  loadAndParseOptions?: LoadAndParseFileOptions;
}): ManualUploadDataSourceMetadata {
  return match(loadResult)
    .with({ type: "csv" }, (csvLoadResult) => {
      return _buildCsvMetadata({ csvLoadResult, file, loadAndParseOptions });
    })
    .with({ type: "xlsx" }, (xlsxLoadResult) => {
      return _buildXlsxMetadata({ xlsxLoadResult, file, loadAndParseOptions });
    })
    .with({ type: "pdf" }, (pdfLoadResult) => {
      return _buildPdfMetadata({ pdfLoadResult, file, loadAndParseOptions });
    })
    .exhaustive();
}
