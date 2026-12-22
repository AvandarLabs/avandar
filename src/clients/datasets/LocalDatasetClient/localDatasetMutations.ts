import { match } from "ts-pattern";
import { ImportJobsManager } from "@/clients/datasets/ImportJobsManager/ImportJobsManager";
import { LocalDatasetSourceCache } from "@/clients/datasets/LocalDatasetClient/LocalDatasetSourceCache";
import { runBackgroundParquetTranscoding } from "@/clients/datasets/LocalDatasetClient/runBackgroundParquetTranscoding/runBackgroundParquetTranscoding";
import { sniffPdfFile } from "@/clients/datasets/pdfSniff";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { DuckDbClient } from "@/clients/DuckDbClient/DuckDbClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { WorkbookImportCancellation } from "./WorkbookImportCancellation";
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
    await LocalDatasetSourceCache.putParsingDataset({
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
    await LocalDatasetSourceCache.putParsingDataset({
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

async function _resumeImport({
  datasetId,
  logger,
  signal,
}: {
  datasetId: Dataset.Id;
  logger: ILogger;
  signal: AbortSignal;
}): ReturnType<LocalDatasetMutationRecord["resumeImport"]> {
  const row = await AvaDexie.DB.LocalDataset.get(datasetId);
  if (
    (row?.sourceFileType === "xlsx" && row.parseStatus === "ready") ||
    !row?.sourceBytes ||
    !row.sourceFileType ||
    !row.parseOptions
  ) {
    logger.log("Cannot resume: no cached source bytes", { datasetId });
    return undefined;
  }
  return await match(row.sourceFileType)
    .with("xlsx", async () => {
      const { resumeXlsxImport } = await import("./resumeXlsxImport");
      return await resumeXlsxImport({ row, signal });
    })
    .with("csv", async () => {
      return _resumeCsvImport(row);
    })
    .with("pdf", async () => {
      await _touchSourceAccess(row.datasetId);
      return undefined;
    })
    .exhaustive();
}

async function _touchSourceAccess(datasetId: Dataset.Id): Promise<void> {
  await AvaDexie.DB.LocalDataset.update(datasetId, {
    lastSourceAccessedAt: Date.now(),
  });
}

function _isCsvParseOptions(
  options: LocalDataset["parseOptions"],
): options is LocalDatasetCsvParseOptions {
  return options?.type === "csv";
}

async function _resumeCsvImport(
  row: LocalDataset,
): ReturnType<LocalDatasetMutationRecord["resumeImport"]> {
  await _touchSourceAccess(row.datasetId);
  if (!row.sourceBytes || !_isCsvParseOptions(row.parseOptions)) {
    return undefined;
  }
  const file = new File(
    [row.sourceBytes],
    row.sourceFileName ?? `${row.datasetId}.csv`,
    { type: row.sourceBytes.type },
  );
  return runBackgroundParquetTranscoding({
    datasetId: row.datasetId,
    workspaceId: row.workspaceId,
    userId: row.userId,
    source: {
      kind: "csv",
      file,
      options: row.parseOptions,
    },
  });
}

function _makeResumeImport(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["resumeImport"] {
  return async ({ datasetId }) => {
    const tracked = WorkbookImportCancellation.beginWorkbookImport(datasetId);
    try {
      return await _resumeImport({
        datasetId,
        logger: context.logger.appendName("resumeImport"),
        signal: tracked.signal,
      });
    } finally {
      tracked.finish();
    }
  };
}

async function _dropLocalRow({
  datasetId,
  expectedOwner,
}: {
  datasetId: Dataset.Id;
  expectedOwner?: string;
}) {
  return AvaDexie.DB.transaction("rw", AvaDexie.DB.LocalDataset, async () => {
    if (expectedOwner !== undefined) {
      const current = await AvaDexie.DB.LocalDataset.get(datasetId);
      if (current?.importOwner !== expectedOwner) {
        return undefined;
      }
    }
    ImportJobsManager.clearJob(datasetId);
    return LocalDatasetSourceCache.dropLocalDatasetData(datasetId);
  });
}

function _makeDropLocalDataset(
  context: Readonly<LocalDatasetMutationContext>,
): LocalDatasetMutationRecord["dropLocalDataset"] {
  return async (params) => {
    const logger = context.logger.appendName("dropLocalDataset");
    const { datasetId, expectedOwner } = params;
    if (expectedOwner === undefined) {
      WorkbookImportCancellation.cancelWorkbookImports(datasetId);
      ImportJobsManager.clearJob(datasetId);
    }
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [datasetId],
      operation: async (lease) => {
        const dropped = await _dropLocalRow(params);
        if (!dropped) {
          return;
        }
        QueryableRelationColumns.forget(datasetId);
        logger.log(
          dropped.retainedOriginal
            ? "Dropped local dataset's derived data, keeping its retained original"
            : "Dropping local dataset",
          params,
        );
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
      const tracked = WorkbookImportCancellation.beginWorkbookImport(
        params.datasetId,
      );
      try {
        const { StartXlsxImport } = await import("./StartXlsxImport");
        return StartXlsxImport.makeStartXlsxImport({ context, tracked })(
          params,
        );
      } catch (error) {
        tracked.finish();
        throw error;
      }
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
