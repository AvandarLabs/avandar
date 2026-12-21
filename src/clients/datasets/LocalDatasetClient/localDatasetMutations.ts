import { match } from "ts-pattern";
import {
  dropLocalDatasetData,
  putParsingDataset,
} from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import { sniffPdfFile } from "@/clients/datasets/pdfSniff";
import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  InsertLocalDatasetFn,
  LocalDatasetMutationContext,
  LocalDatasetMutationRecord,
} from "@/clients/datasets/LocalDatasetClient/localDatasetMutations.types";
import type {
  LocalDataset,
  LocalDatasetCsvParseOptions,
  LocalDatasetSourceFileType,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";
import type { ILogger } from "@avandar/logger";

const PREVIEW_ROW_COUNT = 200;

type DownloadCloudDatasetOptions = {
  logger: ILogger;
  insertLocalDataset: InsertLocalDatasetFn;
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  userId: User.Id;
};

async function _downloadCloudDataset(
  options: Readonly<DownloadCloudDatasetOptions>,
): Promise<LocalDataset | undefined> {
  const { logger: baseLogger, insertLocalDataset, ...params } = options;
  const logger = baseLogger.appendName("fetchCloudDatasetToLocalStorage");
  logger.log("Fetching cloud dataset to local storage", params);
  const parquetData = await DatasetParquetStorageClient.downloadDataset(params);
  return parquetData
    ? insertLocalDataset({
        data: {
          ...params,
          parquetData,
          parseStatus: "ready",
          parseStartedAt: undefined,
          parseFailedReason: undefined,
          sourceBytes: undefined,
          sourceFileName: undefined,
          sourceFileType: undefined,
          sourceFileSize: undefined,
          lastSourceAccessedAt: undefined,
          isSourcePinned: undefined,
          parseOptions: undefined,
        },
      })
    : undefined;
}

function _makeStartCsvImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startCsvImport"] {
  return async (params) => {
    context.logger
      .appendName("startCsvImport")
      .log("Starting CSV import (sniff phase)", {
        datasetId: params.datasetId,
        size: params.file.size,
      });
    const sniff = await DuckDbClient.sniffCsv({
      file: params.file,
      numRowsToSkip: params.parseOptions.numRowsToSkip,
      delimiter: params.parseOptions.delimiter,
      maxPreviewRows: PREVIEW_ROW_COUNT,
    });
    await putParsingDataset({
      ...params,
      sourceFileType: "csv",
      parseOptions: { type: "csv", ...params.parseOptions },
    });
    void runBackgroundParquetTranscoding({
      datasetId: params.datasetId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      displayName: params.displayName,
      source: {
        kind: "csv",
        file: params.file,
        options: { type: "csv", ...params.parseOptions },
      },
    });
    return sniff;
  };
}

async function _startPreparedXlsxJob({
  params,
  sniff,
}: {
  params: Parameters<LocalDatasetMutationRecord["startXlsxImport"]>[0];
  sniff: Awaited<ReturnType<typeof sniffXlsxFile>>;
}): Promise<void> {
  const parseOptions = {
    ...params.parseOptions,
    type: "xlsx" as const,
    sheet: sniff.defaultSheet,
    hasHeader: params.parseOptions.hasHeader ?? true,
    rowsToSkip: Math.max(0, Math.trunc(params.parseOptions.rowsToSkip ?? 0)),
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
  void runBackgroundParquetTranscoding({
    datasetId: params.datasetId,
    workspaceId: params.workspaceId,
    userId: params.userId,
    displayName: params.displayName,
    source: {
      kind: "xlsx",
      file: params.file,
      options: parseOptions,
      prepared: sniff,
    },
  }).catch(() => {});
}

function _makeStartXlsxImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startXlsxImport"] {
  return async (params) => {
    context.logger.log("Preparing XLSX workbook", {
      datasetId: params.datasetId,
    });
    const sniff = await sniffXlsxFile({
      file: params.file,
      sheet: params.parseOptions.sheet,
      hasHeader: params.parseOptions.hasHeader,
      rowsToSkip: params.parseOptions.rowsToSkip,
      maxPreviewRows: PREVIEW_ROW_COUNT,
      signal: params.signal,
    });
    params.signal?.throwIfAborted();
    const { sheets, defaultSheet, columns, previewRows } = sniff;
    const result = { sheets, defaultSheet, columns, previewRows };
    if (!sniff.rowCount) {
      return result;
    }
    await _startPreparedXlsxJob({ params, sniff });
    return result;
  };
}

function _makeStartPdfImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startPdfImport"] {
  return async (params) => {
    context.logger
      .appendName("startPdfImport")
      .log("Storing PDF and reading geometry", {
        datasetId: params.datasetId,
        size: params.file.size,
      });
    const sniff = await sniffPdfFile({
      file: params.file,
      pageRange: params.parseOptions.pageRange,
    });
    await putParsingDataset({
      ...params,
      sourceFileType: "pdf",
      parseOptions: { type: "pdf", pageRange: params.parseOptions.pageRange },
    });
    return sniff;
  };
}

function _makeTranscodePdfExtraction(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["transcodePdfExtraction"] {
  return async (params) => {
    context.logger
      .appendName("transcodePdfExtraction")
      .log("Typing extracted PDF rows", {
        datasetId: params.datasetId,
        size: params.csvFile.size,
      });
    const sniff = await DuckDbClient.sniffCsv({
      file: params.csvFile,
      maxPreviewRows: PREVIEW_ROW_COUNT,
    });
    void runBackgroundParquetTranscoding({
      datasetId: params.datasetId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      source: { kind: "csv", file: params.csvFile, options: { type: "csv" } },
    });
    return { columns: sniff.columns, previewRows: sniff.previewRows };
  };
}

function _makeTranscodeReviewedPdfExtraction(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["transcodeReviewedPdfExtraction"] {
  return async (params) => {
    context.logger
      .appendName("transcodeReviewedPdfExtraction")
      .log("Re-typing reviewed PDF rows", {
        datasetId: params.datasetId,
        size: params.csvFile.size,
      });
    const row = await AvaDexie.DB.LocalDataset.get(params.datasetId);
    if (!row) {
      throw new Error(
        `Cannot re-transcode ${params.datasetId}: it is no longer in local storage.`,
      );
    }
    const result = await runBackgroundParquetTranscoding({
      datasetId: params.datasetId,
      workspaceId: params.workspaceId,
      userId: row.userId,
      source: { kind: "csv", file: params.csvFile, options: { type: "csv" } },
    });
    return { columns: result.columns };
  };
}

function _resolveResumeSource(
  options: Readonly<{
    sourceFileType: LocalDatasetSourceFileType;
    file: File;
    parseOptions: NonNullable<LocalDataset["parseOptions"]>;
  }>,
) {
  const { sourceFileType, file, parseOptions } = options;
  return match(sourceFileType)
    .with("csv", () => {
      return {
        kind: "csv" as const,
        file,
        options: parseOptions as LocalDatasetCsvParseOptions,
      };
    })
    .with("xlsx", () => {
      return {
        kind: "xlsx" as const,
        file,
        options: parseOptions as LocalDatasetXlsxParseOptions,
      };
    })
    .with("pdf", () => {
      // A PDF's parquet comes from region extraction, not a DuckDB reader.
      return undefined;
    })
    .exhaustive();
}

function _makeResumeImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["resumeImport"] {
  return async (params) => {
    const logger = context.logger.appendName("resumeImport");
    const row = await AvaDexie.DB.LocalDataset.get(params.datasetId);
    if (!row?.sourceBytes || !row.sourceFileType || !row.parseOptions) {
      logger.log("Cannot resume: no cached source bytes", params);
      return undefined;
    }
    const sourceFileType = row.sourceFileType;
    await AvaDexie.DB.LocalDataset.update(params.datasetId, {
      lastSourceAccessedAt: Date.now(),
    });
    const file = new File(
      [row.sourceBytes],
      row.sourceFileName ?? `${row.datasetId}.${sourceFileType}`,
      { type: row.sourceBytes.type },
    );
    const source = _resolveResumeSource({
      sourceFileType,
      file,
      parseOptions: row.parseOptions,
    });
    if (!source) {
      logger.log("Cannot resume: unsupported source file type", {
        ...params,
        sourceFileType,
      });
      return undefined;
    }
    return runBackgroundParquetTranscoding({
      datasetId: row.datasetId,
      workspaceId: row.workspaceId,
      userId: row.userId,
      source,
    });
  };
}

function _makeDropLocalDataset(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["dropLocalDataset"] {
  return async (params) => {
    const logger = context.logger.appendName("dropLocalDataset");
    const { retainedOriginal } = await dropLocalDatasetData(params.datasetId);
    logger.log(
      retainedOriginal
        ? "Dropped local dataset's derived data, keeping its retained original"
        : "Dropping local dataset",
      params,
    );
    await DuckDbClient.dropTableViewAndFile({
      tableOrViewName: params.datasetId,
    });
  };
}

function _makeFetchCloudDatasetToLocalStorage(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["fetchCloudDatasetToLocalStorage"] {
  return async (params) => {
    const existingDownload = context.downloads.get(params.datasetId);
    if (existingDownload) {
      return existingDownload;
    }
    const download = _downloadCloudDataset({
      logger: context.logger,
      insertLocalDataset: context.insertLocalDataset,
      ...params,
    }).finally(() => {
      context.downloads.delete(params.datasetId);
    });
    context.downloads.set(params.datasetId, download);
    return download;
  };
}

/** Builds all custom mutation methods for `LocalDatasetClient`. */
export function createLocalDatasetMutations(
  logger: ILogger,
  insertLocalDataset: InsertLocalDatasetFn,
): LocalDatasetMutationRecord {
  const context: LocalDatasetMutationContext = {
    logger,
    downloads: new Map<Dataset.Id, Promise<LocalDataset | undefined>>(),
    insertLocalDataset,
  };
  return {
    startCsvImport: _makeStartCsvImport(context),
    startXlsxImport: _makeStartXlsxImport(context),
    startPdfImport: _makeStartPdfImport(context),
    transcodePdfExtraction: _makeTranscodePdfExtraction(context),
    transcodeReviewedPdfExtraction:
      _makeTranscodeReviewedPdfExtraction(context),
    resumeImport: _makeResumeImport(context),
    dropLocalDataset: _makeDropLocalDataset(context),
    fetchCloudDatasetToLocalStorage:
      _makeFetchCloudDatasetToLocalStorage(context),
  };
}
