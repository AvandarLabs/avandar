import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { normalizeXlsxRowsToSkip } from "@/utils/xlsx/xlsxRowsToSkip";
import {
  putParsingDataset,
  discardOwnedWorkbook,
  updateOwnedWorkbook,
} from "./localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "./runBackgroundParquetTranscoding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type {
  LocalDatasetMutationContext,
  LocalDatasetMutationRecord,
} from "./localDatasetMutations.types";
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
  const { datasetId } = params;
  params.signal?.throwIfAborted();
  const parseOptions = {
    ...params.parseOptions,
    type: "xlsx" as const,
    hasHeader: params.parseOptions.hasHeader ?? true,
    rowsToSkip: normalizeXlsxRowsToSkip(params.parseOptions.rowsToSkip),
  };
  const previous = await AvaDexie.DB.LocalDataset.get(datasetId);
  const owner = await putParsingDataset({
    ...params,
    sourceFileType: "xlsx",
    parseOptions,
    lease,
  });
  try {
    const { sniff, savedColumns } = await _prepareWorkbook(params);
    params.signal?.throwIfAborted();
    if (!sniff.rowCount) {
      if (params.requireReady) {
        throw new Error("Workbook contains no data rows");
      }
      await discardOwnedWorkbook({ datasetId, owner, previous });
    } else {
      parseOptions.sheet = sniff.defaultSheet;
      await updateOwnedWorkbook({ datasetId, owner, update: { parseOptions } });
    }
    return { owner, parseOptions, sniff, savedColumns };
  } catch (error) {
    await discardOwnedWorkbook({ datasetId, owner, previous }).catch(() => {});
    throw error;
  }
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
  if (!sniff.rowCount) {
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
  if (!params.requireReady) {
    preview.resolve(result);
  }
  await job;
  preview.resolve(result);
}

/** Builds the preview and awaited resync workbook import mutation. */
export function makeStartXlsxImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startXlsxImport"] {
  return async (params) => {
    context.logger.log("Preparing XLSX workbook", {
      datasetId: params.datasetId,
    });
    const preview = Promise.withResolvers<SniffResult>();
    void DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [params.datasetId],
      operation: (lease) => {
        return _prepareAndLoad({ params, lease, preview });
      },
    }).catch(preview.reject);
    return preview.promise;
  };
}
