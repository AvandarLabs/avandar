import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type {
  DuckDbColumnSchema,
  DuckDbCsvSniffResult,
  DuckDbLoadCsvResult,
  DuckDbLoadXlsxResult,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  LocalDataset,
  LocalDatasetCsvParseOptions,
  LocalDatasetPdfParseOptions,
  LocalDatasetXlsxParseOptions,
} from "@/models/LocalDataset/LocalDataset.types";
import type { PdfSniffResult } from "@/workers/pdfSniff.worker/pdfSniff.worker";
import type { ILogger } from "@avandar/logger";

/** Shared base parameters for starting a local file import. */
export type LocalImportParams<ParseOptions> = {
  datasetId: Dataset.Id;
  workspaceId: Workspace.Id;
  userId: User.Id;
  file: File;
  parseOptions: ParseOptions;
  displayName?: string;
};

/** Result shape returned by `startXlsxImport`. */
export type LocalXlsxSniffResult = {
  sheets: string[];
  defaultSheet: string;
  columns: string[];
  previewRows: Array<Record<string, unknown>>;
};

/** Callback that inserts a LocalDataset row via the Dexie CRUD client. */
export type InsertLocalDatasetFn = (options: {
  data: LocalDataset;
}) => Promise<LocalDataset>;

/** Internal context passed to local dataset mutation factories. */
export type LocalDatasetMutationContext = {
  logger: ILogger;
  downloads: Map<Dataset.Id, Promise<LocalDataset | undefined>>;
  insertLocalDataset: InsertLocalDatasetFn;
};

/** Mutation surface layered onto LocalDatasetClient. */
export type LocalDatasetMutationRecord = {
  startCsvImport: (
    params: Readonly<
      LocalImportParams<Omit<LocalDatasetCsvParseOptions, "type">>
    >,
  ) => Promise<{
    csvSniff: DuckDbCsvSniffResult;
    columns: DuckDbColumnSchema[];
    previewRows: UnknownRow[];
  }>;
  startXlsxImport: (
    params: Readonly<
      LocalImportParams<Omit<LocalDatasetXlsxParseOptions, "type">>
    >,
  ) => Promise<LocalXlsxSniffResult>;
  startPdfImport: (
    params: Readonly<
      LocalImportParams<Omit<LocalDatasetPdfParseOptions, "type">>
    >,
  ) => Promise<PdfSniffResult>;
  transcodePdfExtraction: (
    params: Readonly<{
      datasetId: Dataset.Id;
      workspaceId: Workspace.Id;
      userId: User.Id;
      csvFile: File;
    }>,
  ) => Promise<{
    columns: DuckDbColumnSchema[];
    previewRows: UnknownRow[];
  }>;
  transcodeReviewedPdfExtraction: (
    params: Readonly<{
      datasetId: Dataset.Id;
      workspaceId: Workspace.Id;
      csvFile: File;
    }>,
  ) => Promise<{ columns: DuckDbColumnSchema[] }>;
  resumeImport: (
    params: Readonly<{ datasetId: Dataset.Id }>,
  ) => Promise<DuckDbLoadCsvResult | DuckDbLoadXlsxResult | undefined>;
  dropLocalDataset: (
    params: Readonly<{
      datasetId: Dataset.Id;
      /** The lease a caller already holds on the dataset. */
      datasetDuckDbLease?: DatasetDuckDbLease;
    }>,
  ) => Promise<void>;
  fetchCloudDatasetToLocalStorage: (
    params: Readonly<{
      datasetId: Dataset.Id;
      workspaceId: Workspace.Id;
      userId: User.Id;
    }>,
  ) => Promise<LocalDataset | undefined>;
};
