import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { normalizeXlsxRowsToSkip } from "@/utils/xlsx/xlsxRowsToSkip";
import {
  putParsingDataset,
  dropLocalDatasetData,
} from "./localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "./runBackgroundParquetTranscoding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  LocalDatasetMutationContext,
  LocalDatasetMutationRecord,
} from "./localDatasetMutations.types";

const PREVIEW_ROW_COUNT = 200;

async function _startPreparedXlsxJob({
  params,
  sniff,
  savedColumns,
}: {
  params: Parameters<LocalDatasetMutationRecord["startXlsxImport"]>[0];
  sniff: Awaited<ReturnType<typeof sniffXlsxFile>>;
  savedColumns?: readonly DatasetColumn.T[];
}): Promise<void> {
  const parseOptions = {
    ...params.parseOptions,
    type: "xlsx" as const,
    sheet: sniff.defaultSheet,
    hasHeader: params.parseOptions.hasHeader ?? true,
    rowsToSkip: normalizeXlsxRowsToSkip(params.parseOptions.rowsToSkip),
  };
  await putParsingDataset({
    ...params,
    sourceFileType: "xlsx",
    parseOptions,
  });
  if (params.signal?.aborted) {
    await dropLocalDatasetData(params.datasetId);
    params.signal.throwIfAborted();
  }
  const job = runBackgroundParquetTranscoding({
    datasetId: params.datasetId,
    workspaceId: params.workspaceId,
    userId: params.userId,
    displayName: params.displayName,
    source: {
      kind: "xlsx",
      file: params.file,
      options: parseOptions,
      prepared: sniff,
      savedColumns,
    },
  });
  if (params.requireReady) {
    await job;
  } else {
    void job.catch(() => {});
  }
}

/** Reads the saved catalog needed for a safe worksheet resync. */
export async function readSavedXlsxColumns(
  datasetId: Dataset.Id,
): Promise<DatasetColumn.T[]> {
  const { DatasetColumnClient } =
    await import("@/clients/datasets/DatasetColumnClient");
  const columns = await DatasetColumnClient.getAll({
    where: { dataset_id: { eq: datasetId } },
  });
  if (!columns?.length) {
    throw new Error("Cannot read saved workbook columns");
  }
  return columns;
}

/** The original physical names, excluding dictionary copies. */
export function getSavedXlsxOriginalNames(
  columns: readonly DatasetColumn.T[],
): string[] {
  return columns
    .filter((column) => {
      return column.dictionaryBindingId === undefined;
    })
    .map((column) => {
      return column.originalName;
    });
}

/** Builds the preview and awaited resync workbook import mutation. */
export function makeStartXlsxImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startXlsxImport"] {
  return async (params) => {
    context.logger.log("Preparing XLSX workbook", {
      datasetId: params.datasetId,
    });
    const savedColumns = params.requireReady
      ? await readSavedXlsxColumns(params.datasetId)
      : undefined;
    const sniff = await sniffXlsxFile({
      file: params.file,
      sheet: params.parseOptions.sheet,
      hasHeader: params.parseOptions.hasHeader,
      rowsToSkip: params.parseOptions.rowsToSkip,
      maxPreviewRows: PREVIEW_ROW_COUNT,
      signal: params.signal,
      ...(savedColumns
        ? {
            expectedOriginalNames: getSavedXlsxOriginalNames(savedColumns),
          }
        : {}),
    });
    params.signal?.throwIfAborted();
    const { sheets, defaultSheet, columns, previewRows } = sniff;
    const result = { sheets, defaultSheet, columns, previewRows };
    if (!sniff.rowCount) {
      if (params.requireReady) {
        throw new Error("Workbook contains no data rows");
      }
      return result;
    }
    await _startPreparedXlsxJob({ params, sniff, savedColumns });
    return result;
  };
}
