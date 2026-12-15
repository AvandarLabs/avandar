import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement } from "react";
import { TestProviders } from "@/test-utils";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  CsvFileLoadResult,
  PdfFileLoadResult,
} from "../../../ManualUploadView/useLoadManualUploadFile/useLoadManualUploadFile";
import type {
  CsvDataSourceMetadata,
  DatasetImportFormValues,
  GoogleSheetsDataSourceMetadata,
  PdfDataSourceMetadata,
} from "../../DatasetImportForm.types";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { ReactElement, ReactNode } from "react";

/** Shared workspace stub used across useSaveDataset tests. */
export const TEST_WORKSPACE = {
  /** ID used by the use save dataset test assertions. */
  id: "00000000-0000-4000-8000-000000000001" as Workspace.Id,
  /** Slug used by the use save dataset test assertions. */
  slug: "test-workspace",
};

/** Shared Dataset model instance returned by mocked save mutations. */
export const SAVED_DATASET = Model.make("Dataset", {
  id: "00000000-0000-4000-8000-000000000002" as Dataset.Id,
  name: "Saved dataset",
  sourceType: "csv_file",
  workspaceId: TEST_WORKSPACE.id,
  ownerId: "00000000-0000-4000-8000-000000000003" as Dataset.T["ownerId"],
  ownerProfileId:
    "00000000-0000-4000-8000-000000000004" as Dataset.T["ownerProfileId"],
  createdAt: "2026-08-13T00:00:00.000Z",
  updatedAt: "2026-08-13T00:00:00.000Z",
  dateOfLastSync: undefined,
  description: undefined,
  isRestricted: false,
});

/** Builds a minimal VARCHAR DuckDB column schema entry. */
export function createDuckDbColumn(columnName: string): DuckDbColumnSchema {
  return {
    column_name: columnName,
    column_type: "VARCHAR",
    default: null,
    extra: null,
    key: null,
    null: "YES",
  };
}

/** Shared CSV form submission values for useSaveDataset tests. */
export const CSV_PARAMS: DatasetImportFormValues & CsvDataSourceMetadata = {
  /** Name used by the use save dataset test assertions. */
  name: "Imported CSV",
  /** Description used by the use save dataset test assertions. */
  description: "",
  /** Source type used by the use save dataset test assertions. */
  sourceType: "csv_file",
  /** Online storage allowed used by the use save dataset test assertions. */
  onlineStorageAllowed: false,
  /** Size in bytes used by CSV params. */
  sizeInBytes: 20,
  /** Parse options used by the use save dataset test assertions. */
  parseOptions: { type: "csv_file" },
  /** Dataset load result used by the use save dataset test assertions. */
  datasetLoadResult: {
    type: "csv",
    id: "csv-load-result" as CsvFileLoadResult["id"],
    csvName: "import.csv",
    numRows: 12,
    numRejectedRows: 0,
    columns: [createDuckDbColumn("name"), createDuckDbColumn("value")],
    errors: { rejectedScans: [], rejectedRows: [] },
    tableName: "import_csv",
    csvSniff: {
      Delimiter: ",",
      Quote: '"',
      Escape: '"',
      NewLineDelimiter: "\n",
      Comment: "#",
      SkipRows: 0,
      HasHeader: true,
      Columns: [],
      DateFormat: null,
      TimestampFormat: null,
      UserArguments: "",
      Prompt: "",
      table_name: "import_csv",
    },
    datasetId: SAVED_DATASET.id,
    parquetData: new Blob(),
  },
};

/**
 * A Google Sheets import of the second tab of a two-tab workbook. The tab is
 * deliberately not the first one, so an insert that ignored the chosen tab
 * could not satisfy the assertions.
 */
export const GOOGLE_SHEETS_PARAMS: DatasetImportFormValues &
  GoogleSheetsDataSourceMetadata = {
  /** Name used by the use save dataset test assertions. */
  name: "Imported Sheet",
  /** Description used by the use save dataset test assertions. */
  description: "",
  /** Source type used by the use save dataset test assertions. */
  sourceType: "google_sheets",
  /** Google account ID used by the use save dataset test assertions. */
  googleAccountId: "108374652910384756291",
  /** Google document ID used by the use save dataset test assertions. */
  googleDocumentId: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789",
  /** Parse options used by the use save dataset test assertions. */
  parseOptions: { type: "google_sheets", sheetName: "Kenya", sheetId: 2 },
  /** Dataset load result used by the use save dataset test assertions. */
  datasetLoadResult: {
    datasetId: SAVED_DATASET.id,
    numRows: 7,
    type: "csv",
    id: "google-sheet-load-result" as CsvFileLoadResult["id"],
    tableName: "import_sheet",
    csvName: "regional-population - Kenya.csv",
    numRejectedRows: 0,
    errors: { rejectedScans: [], rejectedRows: [] },
    columns: [createDuckDbColumn("county"), createDuckDbColumn("residents")],
    csvSniff: {
      Delimiter: ",",
      Quote: '"',
      Escape: '"',
      NewLineDelimiter: "\n",
      Comment: "#",
      SkipRows: 0,
      HasHeader: true,
      Columns: [],
      DateFormat: null,
      TimestampFormat: null,
      UserArguments: "",
      Prompt: "",
      table_name: "import_sheet",
    },
    parquetData: new Blob(),
    spreadsheetName: "regional-population",
    availableTabs: [
      { sheetId: 1, title: "Colombia", index: 0 },
      { sheetId: 2, title: "Kenya", index: 1 },
    ],
    sheetId: 2,
    sheetName: "Kenya",
    previewRows: [],
  },
};

/** React Query + test providers wrapper for renderHook tests. */
export function saveDatasetWrapper({
  children,
}: {
  children: ReactNode;
}): ReactElement {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  return createElement(
    TestProviders,
    null,
    createElement(QueryClientProvider, { client: queryClient }, children),
  );
}

/** Builds a PDF load result fixture with optional overrides. */
export function createPdfLoadResult(
  overrides: Partial<PdfFileLoadResult> = {},
): PdfFileLoadResult {
  return {
    datasetId: SAVED_DATASET.id,
    numRows: 1,
    id: "pdf-load-result",
    type: "pdf",
    pageCount: 3,
    pages: [],
    status: "extracted",
    outputMode: "natural",
    regions: [],
    columns: [createDuckDbColumn("subject"), createDuckDbColumn("value")],
    tables: [],
    classifications: {},
    documentMetadata: {
      title: null,
      organisation: null,
      reportNumber: null,
      publishedAt: null,
    },
    combinedCells: [
      ["subject", "value"],
      ["Kassala", "12"],
    ],
    combinedHeaderRows: 1,
    ...overrides,
  };
}

/** Builds PDF save parameters with optional overrides. */
export function createPdfParams(
  overrides: Partial<PdfDataSourceMetadata> = {},
): DatasetImportFormValues & PdfDataSourceMetadata {
  return {
    name: "Imported PDF",
    description: "",
    sourceType: "pdf_file",
    // Offline-only so the post-save original upload is a no-op here; the row
    // still records hasOriginalFile because PDFs stay pinned locally.
    onlineStorageAllowed: false,
    sizeInBytes: 4096,
    datasetLoadResult: createPdfLoadResult(),
    parseOptions: {
      type: "pdf_file",
      regions: [],
      outputMode: "natural",
      pageRange: [2, 4],
    },
    ...overrides,
  };
}
