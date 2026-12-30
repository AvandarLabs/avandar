import { prop, propEq } from "@avandar/utils";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { XlsxRowsToSkip } from "@/utils/xlsx/XlsxRowsToSkip";
import { LocalDatasetSourceCache } from "./LocalDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "./runBackgroundParquetTranscoding/runBackgroundParquetTranscoding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  LocalDatasetMutationContext,
  LocalDatasetMutationRecord,
} from "./localDatasetMutations.types";
import type { WorkbookImportCancellation } from "./WorkbookImportCancellation";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const PREVIEW_ROW_COUNT = 200;

/** Reads the saved catalog needed for a safe worksheet resync. */
async function readSavedXlsxColumns(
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
function getSavedXlsxOriginalNamesFromColumns(
  columns: readonly DatasetColumn.T[],
): string[] {
  return columns
    .filter(propEq("dictionaryBindingId", undefined))
    .map(prop("originalName"));
}

type StartParams = Parameters<LocalDatasetMutationRecord["startXlsxImport"]>[0];
type SniffResult = Awaited<
  ReturnType<LocalDatasetMutationRecord["startXlsxImport"]>
>;

async function _prepareWorkbook(params: StartParams) {
  const savedColumns = params.requireReady
    ? await readSavedXlsxColumns(params.datasetId)
    : undefined;
  const sniff = await DuckDbClient.sniffXlsx({
    file: params.file,
    sheet: params.parseOptions.sheet,
    hasHeader: params.parseOptions.hasHeader,
    rowsToSkip: params.parseOptions.rowsToSkip,
    maxPreviewRows: params.requireReady ? 0 : PREVIEW_ROW_COUNT,
    signal: params.signal,
    ...(savedColumns
      ? {
          expectedOriginalNames:
            getSavedXlsxOriginalNamesFromColumns(savedColumns),
        }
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
    rowsToSkip: XlsxRowsToSkip.makeNormalizedXlsxRowsToSkipFromParseInput(
      params.parseOptions.rowsToSkip,
    ),
  };
  const { sniff, savedColumns } = await _prepareWorkbook(params);
  params.signal?.throwIfAborted();
  if (!sniff.rowCount) {
    if (params.requireReady) {
      throw new XlsxImportError({ code: "no-data-rows" });
    }
    return { owner: undefined, parseOptions, sniff, savedColumns };
  }
  const resolvedParseOptions = {
    ...parseOptions,
    sheet: sniff.defaultSheet,
  };
  const owner = await LocalDatasetSourceCache.putParsingDataset({
    ...params,
    sourceFileType: "xlsx",
    parseOptions: resolvedParseOptions,
    lease,
  });
  // Once installation commits, the owner must reach job settlement.
  return { owner, parseOptions: resolvedParseOptions, sniff, savedColumns };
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
    isShownByCaller: params.requireReady,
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
function makeStartXlsxImport({
  context,
  tracked,
}: {
  context: Readonly<LocalDatasetMutationContext>;
  tracked: ReturnType<typeof WorkbookImportCancellation.beginWorkbookImport>;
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

/**
 * Saved workbook catalog reads and the start-import mutation factory.
 *
 * `makeStartXlsxImport` is called only by `localDatasetMutations`.
 * `readSavedXlsxColumns` and `getSavedXlsxOriginalNamesFromColumns` are used
 * by `StartXlsxImport` and `resumeXlsxImport`.
 */
export const StartXlsxImport = {
  /** Reads the saved catalog needed for a safe worksheet resync. */
  readSavedXlsxColumns,

  /** The original physical names, excluding dictionary copies. */
  getSavedXlsxOriginalNamesFromColumns,

  /** Builds the preview and awaited resync workbook import mutation. */
  makeStartXlsxImport,
};
