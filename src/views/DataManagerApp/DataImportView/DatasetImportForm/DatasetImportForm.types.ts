import type { GoogleSheetTab } from "$/connectors/googleSheets/GoogleDriveClient/GoogleDriveClient.types";
import type { DatabaseConnection } from "$/models/connections/DatabaseConnection/DatabaseConnection";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PostgresTableDataset } from "$/models/datasets/PostgresTableDataset/PostgresTableDataset";
import type {
  CsvFileLoadResult,
  PdfFileLoadResult,
  XlsxFileLoadResult,
} from "../ManualUploadView/useLoadManualUploadFile/useLoadManualUploadFile";
import type {
  CsvParseOptions,
  FileParseOptions,
  GoogleSheetsParseOptions,
  PdfParseOptions,
  PostgresTableParseOptions,
  XlsxParseOptions,
} from "./useSaveDataset/useSaveDataset";
import type { DuckDbLoadCsvResult } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { UnknownObject } from "@avandar/utils";

/** Public type for dataset import form values. */
export type DatasetImportFormValues = {
  name: string;
  description: string;
};

/** Public type for xlsx data source metadata. */
export type XlsxDataSourceMetadata = {
  sourceType: "xlsx_file";
  onlineStorageAllowed: boolean;
  sizeInBytes: number;

  /** Metadata we extracted during the parsing and loading process */
  datasetLoadResult: XlsxFileLoadResult;

  /**
   * Options used to parse the XLSX. Used in case we need to re-parse and
   * reload the data.
   */
  parseOptions: XlsxParseOptions;
};

/** Public type for CSV data source metadata. */
export type CsvDataSourceMetadata = {
  sourceType: "csv_file";
  onlineStorageAllowed: boolean;
  sizeInBytes: number;

  /** Metadata we extracted during the parsing and loading process */
  datasetLoadResult: CsvFileLoadResult;

  /**
   * Options used to parse the CSV. Used in case we need to re-parse and
   * reload the data.
   */
  parseOptions: CsvParseOptions;
};

/** Public type for PDF data source metadata. */
export type PdfDataSourceMetadata = {
  sourceType: "pdf_file";
  onlineStorageAllowed: boolean;
  sizeInBytes: number;

  /** Geometry we read during the sniff, plus the selection status. */
  datasetLoadResult: PdfFileLoadResult;

  /**
   * Options used to read the PDF. Used in case we need to re-read it, and
   * carries the regions the user has picked (none, right after upload).
   */
  parseOptions: PdfParseOptions;
};

/** Public type for manual upload data source metadata. */
export type ManualUploadDataSourceMetadata =
  | XlsxDataSourceMetadata
  | CsvDataSourceMetadata
  | PdfDataSourceMetadata;

/** Result returned by base load. */
export type BaseLoadResult = {
  datasetId: Dataset.Id;
  numRows: number;
};

/** Result returned by google sheets load. */
export type GoogleSheetsLoadResult = BaseLoadResult &
  DuckDbLoadCsvResult & {
    /**
     * Every tab the workbook contains, from the Sheets API's properties-only
     * read. This is what the tab selector offers, and it is known before any
     * cell is downloaded.
     */
    availableTabs: GoogleSheetTab[];

    /** The `gid` of the tab this dataset was imported from. */
    sheetId: number;

    /** The title of the tab this dataset was imported from. */
    sheetName: string;

    spreadsheetName: string;

    /**
     * The rows the sniff already read, carried through so the form has its
     * preview without a second read.
     */
    previewRows: UnknownObject[];
  };

/** Public type for google sheets data source metadata. */
export type GoogleSheetsDataSourceMetadata = {
  sourceType: "google_sheets";
  googleDocumentId: string;
  googleAccountId: string;
  datasetLoadResult: GoogleSheetsLoadResult;

  /**
   * Options used to parse and load the Google Sheets. Used in case we ever
   * need to re-parse and reload the data.
   */
  parseOptions: GoogleSheetsParseOptions;
};

/** Result returned by postgres table load. */
export type PostgresTableLoadResult = BaseLoadResult &
  DuckDbLoadCsvResult & {
    /** The Postgres schema the table/view lives in. */
    schemaName: string;

    /** The Postgres table or view name. */
    tableName: string;

    /** Whether `tableName` names a table or a view. */
    relationKind: PostgresTableDataset.RelationKind;

    /**
     * The rows the preview already read, carried through so the form has its
     * preview without a second read.
     */
    previewRows: UnknownObject[];
  };

/** Public type for postgres table data source metadata. */
export type PostgresTableDataSourceMetadata = {
  sourceType: "postgres_table";

  /** The saved connection this dataset reads through. */
  connectionId: DatabaseConnection.Id;

  datasetLoadResult: PostgresTableLoadResult;

  /**
   * Options used to load the Postgres table. Used in case we ever need to
   * reload the data.
   */
  parseOptions: PostgresTableParseOptions;
};

/** Public type for data source metadata. */
export type DataSourceMetadata =
  | XlsxDataSourceMetadata
  | CsvDataSourceMetadata
  | PdfDataSourceMetadata
  | GoogleSheetsDataSourceMetadata
  | PostgresTableDataSourceMetadata;

/**
 * How a dataset save ended, as `DatasetImportForm` reports it through
 * `DatasetImportFormProps.protectSave`.
 */
export type DatasetSaveOutcome = "saved" | "rejected" | "unknown";

/** Inputs accepted by dataset import form. */
export type DatasetImportFormProps = {
  /**
   * Regardless of how many rows are passed in, only the first
   * `GlobalAppConfig.dataManagerApp.maxPreviewRows` will be displayed.
   */
  rows: readonly UnknownObject[];
  initialDatasetName: string;
  disableSubmit?: boolean;

  /**
   * The uploaded file, when there is one. Only a PDF needs it: its parse
   * options are chosen by drawing on the rendered page, so the parse
   * controls have to render the document itself.
   */
  sourceFile?: File;

  /** When the user requests to parse the data again. */
  onRequestDataReparse: (parseOptions: FileParseOptions) => void;
  isProcessing?: boolean;

  /**
   * When the user changes the data source metadata, such as the parse options.
   */
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;

  /**
   * If true, show the "cloud storage" toggle which can mark the dataset as
   * offline-only.
   */
  showOnlineStorageAllowed?: boolean;

  /** Source-specific metadata used when persisting the dataset. */
  dataSourceMetadata: DataSourceMetadata;

  /** The parse options for the dataset. This is a controlled component. */
  parseOptions: FileParseOptions;

  /**
   * Holds the local rows of the dataset being saved, for an importer that
   * discards unsaved ones. The form calls it on submit and does not save if it
   * returns `undefined`. Otherwise the form calls the returned callback once
   * the save ends:
   *
   * - `"saved"`: the server holds the dataset, so the rows must be kept.
   * - `"rejected"`: the server refused this attempt and wrote nothing. The rows
   *   may be discarded unless an earlier attempt ended another way.
   * - `"unknown"`: the server may hold the dataset, so the rows must be kept.
   *
   * Omit it when there are no local rows to hold.
   */
  protectSave?: () => ((outcome: DatasetSaveOutcome) => void) | undefined;

  /**
   * Optional callback fired after the dataset is saved successfully.
   * Used by the app-wide import modal to close itself before the
   * default post-save navigation runs.
   *
   * Receives the dataset that was just saved. Callers that do not need it can
   * declare no parameters.
   */
  onAfterSave?: (savedDataset: Dataset.T) => void;

  /**
   * If set, this callback is invoked with the saved dataset instead of
   * navigating to the dataset detail page on success. Forwarded to
   * `useSaveDataset`.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};
