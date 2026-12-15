import { MIMEType, snakeCaseKeysShallow } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { makeCsvFromPdfTable } from "@/clients/datasets/makeCsvFromPdfTable/makeCsvFromPdfTable";
import { makePdfTableFingerprintFromTable } from "@/clients/datasets/pdfTableFingerprint/pdfTableFingerprint";
import { duckDbColumnsToImportedColumns } from "./duckDbColumnsToImportedColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DataSourceMetadata } from "../DatasetImportForm.types";
import type { DatasetInsertContext } from "./useSaveDataset.types";

type PdfPayload = Extract<DataSourceMetadata, { sourceType: "pdf_file" }>;

type TranscodeReviewedPdfOptions = {
  datasetId: Dataset.Id;
  workspaceId: Dataset.T["workspaceId"];
  cells: ReadonlyArray<readonly string[]>;
  headerRows: number;
};

async function _transcodeReviewedPdf(
  options: TranscodeReviewedPdfOptions,
): Promise<
  Awaited<ReturnType<typeof LocalDatasetClient.transcodeReviewedPdfExtraction>>
> {
  const reviewedCsv = makeCsvFromPdfTable({
    cells: options.cells,
    headerRows: options.headerRows,
  });
  return LocalDatasetClient.transcodeReviewedPdfExtraction({
    datasetId: options.datasetId,
    workspaceId: options.workspaceId,
    csvFile: new File([reviewedCsv], `${options.datasetId}.csv`, {
      type: MIMEType.TEXT_CSV,
    }),
  });
}

/** Inserts a dataset backed by a reviewed PDF table extraction. */
export async function savePdfDataset(
  options: Readonly<{ context: DatasetInsertContext; payload: PdfPayload }>,
): Promise<Dataset.T> {
  const { datasetLoadResult, onlineStorageAllowed, parseOptions, sizeInBytes } =
    options.payload;
  if (datasetLoadResult.status !== "extracted") {
    throw new Error("Select a region before saving.");
  }

  // Rebuild from `combinedCells` so review corrections and model-assisted
  // rows reach the persisted dataset instead of the raw import-time sniff.
  const transcode = await _transcodeReviewedPdf({
    datasetId: datasetLoadResult.datasetId,
    workspaceId: options.context.workspaceId,
    cells: datasetLoadResult.combinedCells,
    headerRows: datasetLoadResult.combinedHeaderRows,
  });
  const fingerprint = await makePdfTableFingerprintFromTable({
    cells: datasetLoadResult.combinedCells,
    headerRows: datasetLoadResult.combinedHeaderRows,
  });

  return DatasetClient.insertPdfFileDataset({
    datasetId: datasetLoadResult.datasetId,
    workspaceId: options.context.workspaceId,
    datasetName: options.context.datasetName,
    datasetDescription: options.context.datasetDescription,
    columns: duckDbColumnsToImportedColumns(transcode.columns).map(
      snakeCaseKeysShallow,
    ),
    isInCloudStorage: onlineStorageAllowed,
    sizeInBytes,
    hasOriginalFile: true,
    regions: parseOptions.regions ?? [],
    outputMode: parseOptions.outputMode ?? "natural",
    llmModel: parseOptions.llmModel,
    // Convert the form's inclusive one-based range to zero-based page indices.
    pageRangeStart: parseOptions.pageRange
      ? parseOptions.pageRange[0] - 1
      : undefined,
    pageRangeEnd: parseOptions.pageRange
      ? parseOptions.pageRange[1] - 1
      : undefined,
    fingerprint,
  });
}
