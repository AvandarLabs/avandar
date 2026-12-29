import { MIMEType } from "@avandar/utils";
import { match } from "ts-pattern";
import { uuid } from "$/lib/uuid";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { makeCsvFromPdfTable } from "@/clients/datasets/makeCsvFromPdfTable/makeCsvFromPdfTable";
import { extractPdfRegions } from "@/clients/datasets/pdfSniff";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type {
  CsvFileLoadResult,
  FileLoadResult,
  LoadAndParseFileOptions,
  PdfFileLoadResult,
  XlsxFileLoadResult,
} from "./useLoadManualUploadFile.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  DuckDbColumnSchema,
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { PdfRegion } from "@/workers/pdfSniff/pdfSniff.types";

const EMPTY_PARQUET_PLACEHOLDER = new Blob([], {
  type: MIMEType.APPLICATION_PARQUET,
});

type LoadContext = {
  workspaceId: Dataset.T["workspaceId"];
  userId: User.Id;
  onPreviewRows: (rows: UnknownRow[]) => void;
};

type PdfSniffResult = Awaited<
  ReturnType<typeof LocalDatasetClient.startPdfImport>
>;

/**
 * Convert XLSX sniff column names to VARCHAR schemas for the sniff phase.
 * Background parquet transcoding reconciles to real types afterward.
 */
function _xlsxColumnNamesToSchema(columnNames: string[]): DuckDbColumnSchema[] {
  return columnNames.map((name) => {
    return {
      column_name: name,
      column_type: "VARCHAR",
      null: "YES",
      key: null,
      default: null,
      extra: null,
    };
  });
}

async function _loadCsvManualFile({
  options,
  context,
}: {
  options: Extract<LoadAndParseFileOptions, { type: "csv_file" }>;
  context: LoadContext;
}): Promise<CsvFileLoadResult> {
  const { datasetId, numRowsToSkip, delimiter, file } = options;
  const sniff = await LocalDatasetClient.startCsvImport({
    datasetId,
    workspaceId: context.workspaceId,
    userId: context.userId,
    file,
    parseOptions: { numRowsToSkip, delimiter },
  });
  context.onPreviewRows(sniff.previewRows);
  return {
    datasetId,
    numRows: sniff.previewRows.length,
    id: uuid() as DuckDbLoadCsvResult["id"],
    type: "csv",
    tableName: datasetId,
    csvName: datasetId,
    columns: sniff.columns,
    csvSniff: sniff.csvSniff,
    errors: { rejectedScans: [], rejectedRows: [] },
    numRejectedRows: 0,
    parquetData: EMPTY_PARQUET_PLACEHOLDER,
  };
}

async function _loadXlsxManualFile({
  options,
  context,
}: {
  options: Extract<LoadAndParseFileOptions, { type: "xlsx_file" }>;
  context: LoadContext;
}): Promise<XlsxFileLoadResult> {
  const { datasetId, sheetName, hasHeader, numRowsToSkip, file } = options;
  const sniff = await LocalDatasetClient.startXlsxImport({
    datasetId,
    workspaceId: context.workspaceId,
    userId: context.userId,
    file,
    parseOptions: { sheet: sheetName, hasHeader, rowsToSkip: numRowsToSkip },
  });
  context.onPreviewRows(sniff.previewRows as UnknownRow[]);
  return {
    datasetId,
    numRows: sniff.previewRows.length,
    id: uuid() as DuckDbLoadXlsxResult["id"],
    type: "xlsx",
    tableName: datasetId,
    xlsxName: datasetId,
    columns: _xlsxColumnNamesToSchema(sniff.columns),
    sheet: sniff.defaultSheet,
    parquetData: EMPTY_PARQUET_PLACEHOLDER,
    availableSheetNames: sniff.sheets,
  };
}

function _buildNeedsSelectionPdfResult({
  datasetId,
  sniff,
}: {
  datasetId: Dataset.Id;
  sniff: PdfSniffResult;
}): PdfFileLoadResult {
  return {
    datasetId,
    numRows: 0,
    id: uuid(),
    type: "pdf",
    pageCount: sniff.pageCount,
    pages: sniff.pages,
    status: "needs_selection",
    outputMode: undefined,
    regions: [],
    columns: [],
    tables: [],
    classifications: {},
    documentMetadata: sniff.documentMetadata,
    combinedCells: [],
    combinedHeaderRows: 0,
  };
}

type BuildExtractedPdfLoadResultOptions = {
  datasetId: Dataset.Id;
  sniff: PdfSniffResult;
  extracted: Awaited<ReturnType<typeof extractPdfRegions>>;
  readRegions: PdfRegion[];
  columns: DuckDbColumnSchema[];
};

function _buildExtractedPdfLoadResult(
  options: BuildExtractedPdfLoadResultOptions,
): PdfFileLoadResult {
  const { datasetId, sniff, extracted, readRegions, columns } = options;
  return {
    datasetId,
    numRows: Math.max(
      0,
      extracted.combined.cells.length - extracted.combined.headerRows,
    ),
    id: uuid(),
    type: "pdf",
    pageCount: sniff.pageCount,
    pages: sniff.pages,
    status: "extracted",
    outputMode: extracted.combined.outputMode,
    regions: readRegions,
    columns,
    tables: extracted.tables,
    classifications: extracted.classifications,
    documentMetadata: sniff.documentMetadata,
    combinedCells: extracted.combined.cells,
    combinedHeaderRows: extracted.combined.headerRows,
  };
}

/** Keeps each drawn region, taking the shape extraction resolved for it. */
function _resolveReadRegions({
  regions,
  extracted,
}: {
  regions: readonly PdfRegion[];
  extracted: Awaited<ReturnType<typeof extractPdfRegions>>;
}): PdfRegion[] {
  return regions.map((region): PdfRegion => {
    const shape = extracted.resolvedShapes[region.id];
    return shape === undefined || shape === region.shape
      ? region
      : { ...region, shape };
  });
}

async function _extractAndTranscodePdfRegions({
  options,
  sniff,
  context,
}: {
  options: Extract<LoadAndParseFileOptions, { type: "pdf_file" }>;
  sniff: PdfSniffResult;
  context: LoadContext;
}): Promise<PdfFileLoadResult> {
  const {
    datasetId,
    regions = [],
    outputMode,
    isOutputModeUserChosen = false,
  } = options;
  const extracted = await extractPdfRegions({
    pages: sniff.pages,
    regions,
    documentMetadata: sniff.documentMetadata,
    outputMode: isOutputModeUserChosen ? outputMode : undefined,
  });
  const readRegions = _resolveReadRegions({ regions, extracted });
  const csv = makeCsvFromPdfTable({
    cells: extracted.combined.cells,
    headerRows: extracted.combined.headerRows,
  });
  const csvSniff = await LocalDatasetClient.transcodePdfExtraction({
    datasetId,
    workspaceId: context.workspaceId,
    userId: context.userId,
    csvFile: new File([csv], `${datasetId}.csv`, { type: MIMEType.TEXT_CSV }),
  });
  context.onPreviewRows(csvSniff.previewRows);
  return _buildExtractedPdfLoadResult({
    datasetId,
    sniff,
    extracted,
    readRegions,
    columns: csvSniff.columns,
  });
}

async function _loadPdfManualFile({
  options,
  context,
}: {
  options: Extract<LoadAndParseFileOptions, { type: "pdf_file" }>;
  context: LoadContext;
}): Promise<PdfFileLoadResult> {
  const sniff = await LocalDatasetClient.startPdfImport({
    datasetId: options.datasetId,
    workspaceId: context.workspaceId,
    userId: context.userId,
    file: options.file,
    parseOptions: { pageRange: options.pageRange },
  });
  if ((options.regions ?? []).length === 0) {
    context.onPreviewRows([]);
    return _buildNeedsSelectionPdfResult({
      datasetId: options.datasetId,
      sniff,
    });
  }
  return _extractAndTranscodePdfRegions({ options, sniff, context });
}

/** Dispatches a manual upload sniff across CSV, XLSX, and PDF pipelines. */
export function loadManualUploadFileResult(
  options: LoadAndParseFileOptions,
  context: LoadContext,
): Promise<FileLoadResult> {
  return match(options)
    .with({ type: "csv_file" }, (csvOptions) => {
      return _loadCsvManualFile({ options: csvOptions, context });
    })
    .with({ type: "xlsx_file" }, (xlsxOptions) => {
      return _loadXlsxManualFile({ options: xlsxOptions, context });
    })
    .with({ type: "pdf_file" }, (pdfOptions) => {
      return _loadPdfManualFile({ options: pdfOptions, context });
    })
    .exhaustive();
}
