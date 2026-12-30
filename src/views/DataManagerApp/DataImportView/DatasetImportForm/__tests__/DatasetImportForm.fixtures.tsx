/** Test fixtures and render helpers for `DatasetImportForm.test.tsx`. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { render } from "@/test-utils";
import { DatasetImportForm } from "../DatasetImportForm";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  CsvDataSourceMetadata,
  DataSourceMetadata,
} from "../DatasetImportForm.types";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type { RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

export { saveDatasetMock } from "./DatasetImportForm.mocks";

const CSV_DATASET_ID = "11111111-1111-1111-1111-111111111111" as Dataset.Id;
const XLSX_DATASET_ID = "22222222-2222-2222-2222-222222222222" as Dataset.Id;

function _columnSchema({
  columnName,
  columnType,
}: {
  columnName: string;
  columnType: DuckDbColumnSchema["column_type"];
}): DuckDbColumnSchema {
  return {
    column_name: columnName,
    column_type: columnType,
    default: null,
    extra: null,
    key: null,
    null: "YES",
  };
}

/**
 * Builds valid CSV import metadata for `DatasetImportForm.test.tsx` so tests
 * can mount the form and submit or reparse without real file sniffing.
 */
export function makeCsvDataSourceMetadata(): CsvDataSourceMetadata {
  const columns = [
    _columnSchema({ columnName: "city", columnType: "VARCHAR" }),
  ];
  return {
    sourceType: "csv_file",
    onlineStorageAllowed: true,
    sizeInBytes: 10,
    datasetLoadResult: {
      id: uuid(),
      type: "csv",
      tableName: "dataset_1",
      csvName: "dataset_1",
      numRows: 3,
      columns,
      numRejectedRows: 0,
      errors: { rejectedRows: [], rejectedScans: [] },
      csvSniff: {
        Delimiter: ",",
        Quote: '"',
        Escape: '"',
        NewLineDelimiter: "\n",
        Comment: "",
        SkipRows: 0,
        HasHeader: true,
        Columns: [{ name: "city", type: "VARCHAR" }],
        DateFormat: null,
        TimestampFormat: null,
        UserArguments: "",
        Prompt: "",
        table_name: "dataset_1",
      },
      datasetId: CSV_DATASET_ID,
      parquetData: new Blob(),
    },
    parseOptions: { type: "csv_file", numRowsToSkip: 0, delimiter: "," },
  };
}

/**
 * Builds valid XLSX import metadata with the given workbook sheet names for
 * `DatasetImportForm.test.tsx` sheet-picker and header-option tests.
 */
export function makeXlsxDataSourceMetadataFromSheetNames(
  sheetNames: readonly string[],
): DataSourceMetadata {
  const columns = [
    _columnSchema({ columnName: "city", columnType: "VARCHAR" }),
  ];
  return {
    sourceType: "xlsx_file",
    onlineStorageAllowed: true,
    sizeInBytes: 10,
    datasetLoadResult: {
      id: uuid(),
      type: "xlsx",
      tableName: "dataset_2",
      xlsxName: "dataset_2",
      numRows: 3,
      columns,
      sheet: sheetNames[0],
      datasetId: XLSX_DATASET_ID,
      availableSheetNames: [...sheetNames],
      appliedOptions: {
        sheetName: sheetNames[0]!,
        hasHeader: true,
        numRowsToSkip: 0,
      },
      parquetData: new Blob(),
    },
    parseOptions: {
      type: "xlsx_file",
      sheetName: sheetNames[0],
      hasHeader: true,
      dateFormat: null,
      timestampFormat: null,
      numRowsToSkip: 0,
    },
  };
}

/**
 * Renders a test element inside a fresh `QueryClientProvider` with mutation
 * retries disabled, used by `DatasetImportForm.test.tsx` to exercise real
 * TanStack mutation lifecycles.
 */
export function renderWithQueryClient(ui: ReactElement): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  return render(ui, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
    },
  });
}

type RenderDatasetImportFormOptions = {
  initialDatasetName?: string;
  isProcessing?: boolean;
  metadata: DataSourceMetadata;
  onDataSourceMetadataChange?: (metadata: DataSourceMetadata) => void;
  onRequestDataReparse?: () => void;
};

/**
 * Renders `DatasetImportForm` with default rows and spy callbacks inside a
 * fresh `QueryClientProvider` for `DatasetImportForm.test.tsx`.
 */
export function renderDatasetImportForm(
  options: Readonly<RenderDatasetImportFormOptions>,
): RenderResult {
  return renderWithQueryClient(
    <DatasetImportForm
      rows={[{ city: "LA" }]}
      initialDatasetName={options.initialDatasetName ?? "cities.csv"}
      isProcessing={options.isProcessing}
      onRequestDataReparse={options.onRequestDataReparse ?? vi.fn()}
      onDataSourceMetadataChange={options.onDataSourceMetadataChange ?? vi.fn()}
      dataSourceMetadata={options.metadata}
      parseOptions={options.metadata.parseOptions}
    />,
  );
}

/**
 * Creates a manually settled promise so `DatasetImportForm.test.tsx` can keep
 * a save mutation pending while firing UI actions and settle it on demand.
 */
export function makeDeferredPromise<T>(): {
  promise: Promise<T>;
  reject: (error: Error) => void;
  resolve: (value: T) => void;
} {
  let resolvePromise: ((value: T) => void) | undefined;
  let rejectPromise: ((error: Error) => void) | undefined;
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return {
    promise,
    resolve: (value) => {
      resolvePromise?.(value);
    },
    reject: (error) => {
      rejectPromise?.(error);
    },
  };
}
