import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { normalizeXlsxRowsToSkip } from "@/utils/xlsx/xlsxRowsToSkip";
import { putParsingDataset } from "./localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "./runBackgroundParquetTranscoding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  LocalDatasetMutationContext,
  LocalDatasetMutationRecord,
} from "./localDatasetMutations.types";
import type { beginWorkbookImport } from "./workbookImportCancellation";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const PREVIEW_ROW_COUNT = 200;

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

type StartParams = Parameters<LocalDatasetMutationRecord["startXlsxImport"]>[0];
type SniffResult = Awaited<
  ReturnType<LocalDatasetMutationRecord["startXlsxImport"]>
>;

async function _prepareWorkbook(params: StartParams) {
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
      ? { expectedOriginalNames: getSavedXlsxOriginalNames(savedColumns) }
      : {}),
  });
  return { sniff, savedColumns };
}

async function _prepareOwnedWorkbook({
  params,
  lease,
}: {
  params: StartParams;
  lease: DatasetDuckDbLease;
}) {
  params.signal?.throwIfAborted();
  const parseOptions = {
    ...params.parseOptions,
    type: "xlsx" as const,
    hasHeader: params.parseOptions.hasHeader ?? true,
    rowsToSkip: normalizeXlsxRowsToSkip(params.parseOptions.rowsToSkip),
  };
  const { sniff, savedColumns } = await _prepareWorkbook(params);
  params.signal?.throwIfAborted();
  if (!sniff.rowCount) {
    if (params.requireReady) {
      throw new Error("Workbook contains no data rows");
    }
    return { owner: undefined, parseOptions, sniff, savedColumns };
  }
  parseOptions.sheet = sniff.defaultSheet;
  const owner = await putParsingDataset({
    ...params,
    sourceFileType: "xlsx",
    parseOptions,
    lease,
  });
  // Once installation commits, the owner must reach job settlement.
  return { owner, parseOptions, sniff, savedColumns };
}

async function _prepareAndLoad(options: {
  params: StartParams;
  lease: DatasetDuckDbLease;
  preview: PromiseWithResolvers<SniffResult>;
}): Promise<void> {
  const { params, lease, preview } = options;
  const { owner, parseOptions, sniff, savedColumns } =
    await _prepareOwnedWorkbook({ params, lease });
  const result = {
    sheets: sniff.sheets,
    defaultSheet: sniff.defaultSheet,
    columns: sniff.columns,
    previewRows: sniff.previewRows,
  };
  if (!owner) {
    preview.resolve(result);
    return;
  }
  const job = runBackgroundParquetTranscoding({
    ...params,
    lease,
    source: {
      kind: "xlsx",
      owner,
      file: params.file,
      options: parseOptions,
      prepared: sniff,
      savedColumns,
    },
  });
  if (!params.requireReady && !params.signal?.aborted) {
    preview.resolve(result);
  }
  await job;
  preview.resolve(result);
}

/** Builds the preview and awaited resync workbook import mutation. */
export function makeStartXlsxImport({
  context,
  tracked,
}: {
  context: Readonly<LocalDatasetMutationContext>;
  tracked: ReturnType<typeof beginWorkbookImport>;
}): LocalDatasetMutationRecord["startXlsxImport"] {
  return async (params) => {
    context.logger.log("Preparing XLSX workbook", {
      datasetId: params.datasetId,
    });
    const preview = Promise.withResolvers<SniffResult>();
    const signal = params.signal
      ? AbortSignal.any([params.signal, tracked.signal])
      : tracked.signal;
    void DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [params.datasetId],
      operation: (lease) => {
        return _prepareAndLoad({
          params: { ...params, signal },
          lease,
          preview,
        });
      },
    })
      .catch(preview.reject)
      .finally(tracked.finish);
    return preview.promise;
  };
}
