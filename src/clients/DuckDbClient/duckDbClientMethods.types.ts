import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { SniffCsvOptions } from "@/clients/DuckDbClient/csvParse/sniffCsvFile";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbColumnSchema,
  DuckDbCsvSniffResult,
  DuckDbLoadCsvResult,
  DuckDbLoadParquetResult,
  DuckDbLoadXlsxResult,
  DuckDbStructuredQuery,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  DuckDbLoadParquetOptions,
  DuckDbRunRawQuery,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { DuckDbSpatialAvailability } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type {
  DuckDbLoadPreparedXlsxOptions,
  DuckDbLoadXlsxOptions,
} from "@/clients/DuckDbClient/DuckDbXlsxLoad";
import type {
  PreparedXlsx,
  SniffXlsxOptions,
} from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";
import type * as duckdb from "@duckdb/duckdb-wasm";

type TableNameLeaseOptions = Readonly<{
  tableName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
}>;

/** Table introspection and drop methods on the DuckDB client. */
export type DuckDbTableMethods = {
  getTableNames: () => Promise<string[]>;
  getViewNames: () => Promise<string[]>;
  hasTable: (tableName: string) => Promise<boolean>;
  hasView: (viewName: string) => Promise<boolean>;
  getTableOrViewNames: () => Promise<string[]>;
  hasTableOrView: (tableNameOrViewName: string) => Promise<boolean>;
  getTableRowCount: (options: TableNameLeaseOptions) => Promise<number>;
  getTableSchema: (
    options: TableNameLeaseOptions,
  ) => Promise<DuckDbColumnSchema[]>;
  dropTableViewAndFile: (
    options: Readonly<{
      tableOrViewName: string;
      datasetDuckDbLease?: DatasetDuckDbLease;
    }>,
  ) => Promise<void>;
};

/** File loading methods on the DuckDB client. */
export type DuckDbLoadMethods = {
  sniffCsv: (options: Readonly<SniffCsvOptions>) => Promise<{
    csvSniff: DuckDbCsvSniffResult;
    columns: DuckDbColumnSchema[];
    previewRows: UnknownRow[];
  }>;
  sniffXlsx: (options: Readonly<SniffXlsxOptions>) => Promise<PreparedXlsx>;
  loadCsv: (
    options: Readonly<DuckDbLoadCsvOptions>,
  ) => Promise<DuckDbLoadCsvResult>;
  loadXlsx: (
    options: Readonly<DuckDbLoadXlsxOptions>,
  ) => Promise<DuckDbLoadXlsxResult>;
  loadPreparedXlsx: (
    options: Readonly<DuckDbLoadPreparedXlsxOptions>,
  ) => Promise<DuckDbLoadXlsxResult>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<DuckDbLoadParquetResult>;
};

/** Parquet blob transform and export methods on the DuckDB client. */
export type DuckDbParquetMethods = {
  projectParquetBlob: (
    options: Readonly<{
      columns: readonly string[];
      datasetDuckDbLease: DatasetDuckDbLease;
      parquetBlob: Blob;
    }>,
  ) => Promise<Blob>;
  mergeParquetBlobs: (
    options: Readonly<{
      datasetDuckDbLease: DatasetDuckDbLease;
      parquetBlobs: readonly Blob[];
    }>,
  ) => Promise<Blob>;
  previewParquetBlob: (
    options: Readonly<{ parquetBlob: Blob; maxPreviewRows: number }>,
  ) => Promise<{ columns: DuckDbColumnSchema[]; previewRows: UnknownRow[] }>;
  exportTableAsParquet: (
    tableOrViewName: string,
    conn?: duckdb.AsyncDuckDBConnection,
  ) => Promise<Blob>;
};

/** Raw, paged, and structured query methods on the DuckDB client. */
export type DuckDbQueryMethods = {
  runRawQuery: DuckDbRunRawQuery;
  getPage: <T extends UnknownRow>(
    options: Omit<
      DuckDbStructuredQuery & { pageSize: number; pageNum: number },
      "limit" | "offset"
    >,
  ) => Promise<QueryResult.Page<T>>;
  forEachQueryPage: <T extends UnknownRow>(
    options: Readonly<{
      query: Omit<DuckDbStructuredQuery, "limit" | "offset"> & {
        pageSize?: number;
      };
      callback: (page: QueryResult.Page<T>) => void | Promise<void>;
    }>,
  ) => Promise<{ numPages: number; numRows: number }>;
  runStructuredQuery: <RowObject extends UnknownRow>(
    options: Readonly<DuckDbStructuredQuery>,
  ) => Promise<QueryResult.T<RowObject>>;
};

/** Lifecycle and connection methods on the DuckDB client. */
export type DuckDbLifecycleMethods = {
  initialize: () => Promise<void>;
  ensureSpatial: () => Promise<boolean>;
  ensureExcel: () => Promise<boolean>;
  getSpatialAvailability: () => DuckDbSpatialAvailability;
  subscribeSpatialAvailability: (listener: () => void) => () => void;
  withConnection: <T>(
    callback: (conn: duckdb.AsyncDuckDBConnection) => Promise<T>,
  ) => Promise<T>;
};

/** Full public interface of the browser DuckDB client. */
export type DuckDbClientInstance = DuckDbLifecycleMethods &
  DuckDbTableMethods &
  DuckDbLoadMethods &
  DuckDbParquetMethods &
  DuckDbQueryMethods;
