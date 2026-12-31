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
      records: context.records,
      ...params,
      sourceFileType: "csv",
      parseOptions: { type: "csv", ...params.parseOptions },
    });
    void runBackgroundParquetTranscoding({
      records: context.records,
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

function _makeStartXlsxImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["startXlsxImport"] {
  return async (params) => {
    context.logger
      .appendName("startXlsxImport")
      .log("Starting XLSX import (sniff phase)", {
        datasetId: params.datasetId,
        size: params.file.size,
      });
    const sniff = await sniffXlsxFile({
      file: params.file,
      sheet: params.parseOptions.sheet,
      hasHeader: params.parseOptions.hasHeader,
      rowsToSkip: params.parseOptions.rowsToSkip,
      maxPreviewRows: PREVIEW_ROW_COUNT,
    });
    const parseOptions = {
      type: "xlsx" as const,
      sheet: params.parseOptions.sheet ?? sniff.defaultSheet,
      hasHeader: params.parseOptions.hasHeader,
      rowsToSkip: params.parseOptions.rowsToSkip,
    };
    await putParsingDataset({
      records: context.records,
      ...params,
      sourceFileType: "xlsx",
      parseOptions,
    });
    void runBackgroundParquetTranscoding({
      records: context.records,
      datasetId: params.datasetId,
      workspaceId: params.workspaceId,
      userId: params.userId,
      displayName: params.displayName,
      source: { kind: "xlsx", file: params.file, options: parseOptions },
    });
    return sniff;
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
      records: context.records,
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
      records: context.records,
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
    const row = await context.records.read(params.datasetId);
    if (!row) {
      throw new Error(
        `Cannot re-transcode ${params.datasetId}: it is no longer in local storage.`,
      );
    }
    const result = await runBackgroundParquetTranscoding({
      records: context.records,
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
    const row = await context.records.read(params.datasetId);
    if (!row?.sourceBytes || !row.sourceFileType || !row.parseOptions) {
      logger.log("Cannot resume: no cached source bytes", params);
      return undefined;
    }
    const sourceFileType = row.sourceFileType;
    await context.records.update({
      id: params.datasetId,
      data: { lastSourceAccessedAt: Date.now() },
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
      records: context.records,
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
    const { retainedOriginal } = await dropLocalDatasetData({
      records: context.records,
      datasetId: params.datasetId,
    });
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
  options: Readonly<Omit<LocalDatasetMutationContext, "downloads">>,
): LocalDatasetMutationRecord {
  const context: LocalDatasetMutationContext = {
    ...options,
    downloads: new Map<Dataset.Id, Promise<LocalDataset | undefined>>(),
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
