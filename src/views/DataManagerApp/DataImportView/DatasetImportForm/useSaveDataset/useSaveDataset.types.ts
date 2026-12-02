import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetImportFormValues,
  DataSourceMetadata,
} from "../DatasetImportForm.types";
import type { PdfRegion } from "@/workers/pdfSniff/pdfSniff.types";
import type { useMutation } from "@avandar/query-hooks";
import type { useNavigate } from "@tanstack/react-router";

export type CsvParseOptions = {
  type: "csv_file";
  numRowsToSkip?: number;
  delimiter?: string;
};

export type XlsxParseOptions = {
  type: "xlsx_file";
  sheetName?: string;
  hasHeader?: boolean;
  dateFormat?: string | null;
  timestampFormat?: string | null;
  numRowsToSkip?: number;
};

export type PdfParseOptions = {
  type: "pdf_file";
  /**
   * Regions the user has chosen to extract. Empty until they pick one, which
   * is the normal state immediately after upload.
   */
  regions?: readonly PdfRegion[];
  /** Inclusive, one-based page range the user limited reading to. */
  pageRange?: readonly [number, number];
  outputMode?: "natural" | "observations";
  /**
   * True once the user has picked the row shape themselves.
   *
   * The same distinction `PdfRegion.isShapeUserChosen` draws, for the same
   * reason: a resolved mode and a chosen mode are both just a value in
   * `outputMode`, and only the flag tells the next extraction which one it is
   * looking at. Not persisted, because a saved dataset's stored `outputMode`
   * is itself the record of the decision.
   */
  isOutputModeUserChosen?: boolean;
  /**
   * Which model contributed rows, or undefined when the rows came from rules
   * alone. Set by the picker's assist and written to `llm_model` on save,
   * because the workspace privacy log has to be able to answer "did a model
   * see this document" from the dataset row by itself.
   */
  llmModel?: string;
};

export type GoogleSheetsParseOptions = {
  type: "google_sheets";

  /** The title of the tab to read. `undefined` means the first tab. */
  sheetName?: string;

  /**
   * The `gid` of the tab to read, which is what the export URL addresses.
   *
   * Preferred over `sheetName` when both are present, because a title can be
   * changed in the Sheets UI and a gid cannot. The title is still carried so a
   * saved dataset records which tab a human would recognise.
   */
  sheetId?: number;
};

export type PostgresTableParseOptions = {
  type: "postgres_table";
};

export type FileParseOptions =
  | CsvParseOptions
  | XlsxParseOptions
  | PdfParseOptions
  | GoogleSheetsParseOptions
  | PostgresTableParseOptions;

export type UseSaveDatasetOptions = {
  /**
   * Called once the dataset has been saved and the success notification
   * has fired, just before the default navigation to the dataset view.
   * Used by the app-wide import modal to close itself.
   */
  onAfterSave?: (savedDataset: Dataset.T) => void;

  /**
   * If set, the default redirect to the dataset view is skipped and this
   * callback is invoked with the saved dataset instead. Use this when the
   * caller wants to handle the post-save action itself (e.g. opening the
   * dataset in the Data Explorer instead of navigating to its detail page).
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

export type SaveDatasetValues = DatasetImportFormValues & DataSourceMetadata;

export type SaveDatasetMutationContext = {
  isFirstInWorkspace?: boolean;
};

export type DatasetInsertContext = {
  datasetDescription: string;
  datasetName: string;
  workspaceId: Dataset.T["workspaceId"];
};

export type SaveDatasetMutationOptions = Parameters<
  typeof useMutation<
    Dataset.T,
    SaveDatasetValues,
    Error,
    SaveDatasetMutationContext
  >
>[0];

export type SaveDatasetNotificationCopy = {
  buildSuccessMessage: (datasetName: string) => string;
  errorMessage: string;
  errorTitle: string;
  successTitle: string;
};

export type CreateSaveDatasetMutationOptions = {
  navigate: ReturnType<typeof useNavigate>;
  notificationCopy: SaveDatasetNotificationCopy;
  onAfterSave: UseSaveDatasetOptions["onAfterSave"];
  onSaveSuccess: UseSaveDatasetOptions["onSaveSuccess"];
  workspaceDatasets: Dataset.T[] | undefined;
  workspaceId: Dataset.T["workspaceId"];
  workspaceSlug: string;
};

export type LogDatasetImportedOptions = {
  isFirstInWorkspace: boolean | undefined;
  params: SaveDatasetValues;
  savedDataset: Dataset.T;
  workspaceId: Dataset.T["workspaceId"];
};

export type NavigateAfterDatasetSaveOptions = {
  navigate: ReturnType<typeof useNavigate>;
  onAfterSave: UseSaveDatasetOptions["onAfterSave"];
  onSaveSuccess: UseSaveDatasetOptions["onSaveSuccess"];
  savedDataset: Dataset.T;
  workspaceSlug: string;
};
