import { match } from "ts-pattern";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager";
import {
  dropLocalDatasetData,
  putParsingDataset,
} from "@/clients/datasets/LocalDatasetClient/localDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding";
import { sniffPdfFile } from "@/clients/datasets/pdfSniff";
import { sniffXlsxFile } from "@/clients/datasets/xlsxSniff";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { BackgroundTranscodeSource } from "./runBackgroundParquetTranscoding";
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

async function _prepareSavedResumeSource({
  source,
  datasetId,
}: {
  source: NonNullable<ReturnType<typeof _resolveResumeSource>>;
  datasetId: Dataset.Id;
}): Promise<BackgroundTranscodeSource> {
  if (source.kind !== "xlsx") {
    return source;
  }
  const { DatasetClient } =
    await import("@/clients/datasets/DatasetClient/DatasetClient");
  const dataset = await DatasetClient.getOne({
    where: { id: { eq: datasetId } },
  });
  if (!dataset) {
    return source;
  }
  const { readSavedXlsxColumns, getSavedXlsxOriginalNames } =
    await import("./startXlsxImport");
  const savedColumns = await readSavedXlsxColumns(datasetId);
  const prepared = await sniffXlsxFile({
    file: source.file,
    sheet: source.options.sheet,
    hasHeader: source.options.hasHeader,
    rowsToSkip: source.options.rowsToSkip,
    maxPreviewRows: 0,
    expectedOriginalNames: getSavedXlsxOriginalNames(savedColumns),
  });
  if (!prepared.rowCount) {
    throw new Error("Workbook contains no data rows");
  }
  return { ...source, prepared, savedColumns };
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
      source: await _prepareSavedResumeSource({
        source,
        datasetId: row.datasetId,
      }),
    });
  };
}

function _makeDropLocalDataset(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["dropLocalDataset"] {
  return async (params) => {
    const logger = context.logger.appendName("dropLocalDataset");
    ImportJobsManager.clearJob(params.datasetId);
    const { retainedOriginal } = await AvaDexie.DB.transaction(
      "rw",
      AvaDexie.DB.LocalDataset,
      () => {
        return dropLocalDatasetData(params.datasetId);
      },
    );
    logger.log(
      retainedOriginal
        ? "Dropped local dataset's derived data, keeping its retained original"
        : "Dropping local dataset",
      params,
    );
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [params.datasetId],
      operation: async (lease) => {
        // A replacement import can have been cached while this drop waited.
        const current = await AvaDexie.DB.LocalDataset.get(params.datasetId);
        if (current && !retainedOriginal) {
          return;
        }
        await DuckDbClient.dropTableViewAndFile({
          tableOrViewName: params.datasetId,
          datasetDuckDbLease: lease,
        });
      },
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
    startXlsxImport: async (params) => {
      const { makeStartXlsxImport } = await import("./startXlsxImport");
      return makeStartXlsxImport(context)(params);
    },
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
