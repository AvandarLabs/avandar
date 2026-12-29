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
  DuckDbDropTableViewAndFileOptions,
  DuckDbLoadParquetOptions,
  DuckDbRunRawQuery,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { DuckDbLoadCsvOptions } from "@/clients/DuckDbClient/duckDbCsvLoad";
import type { DuckDbSpatialAvailability } from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";
import type { DuckDbLoadXlsxOptions } from "@/clients/DuckDbClient/duckDbXlsxLoad";
import type { DistinctAddresses } from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";
import type * as duckdb from "@duckdb/duckdb-wasm";

export type {
  DistinctAddresses,
  DistinctAddressRow,
} from "@/clients/DuckDbClient/readDistinctAddresses/readDistinctAddresses";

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
    options: Readonly<DuckDbDropTableViewAndFileOptions>,
  ) => Promise<void>;
};

/** File loading methods on the DuckDB client. */
export type DuckDbLoadMethods = {
  sniffCsv: (options: Readonly<SniffCsvOptions>) => Promise<{
    csvSniff: DuckDbCsvSniffResult;
    columns: DuckDbColumnSchema[];
    previewRows: UnknownRow[];
  }>;
  loadCsv: (
    options: Readonly<DuckDbLoadCsvOptions>,
  ) => Promise<DuckDbLoadCsvResult>;
  loadXlsx: (
    options: Readonly<DuckDbLoadXlsxOptions>,
  ) => Promise<DuckDbLoadXlsxResult>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<DuckDbLoadParquetResult>;
};

/** Parquet blob transform, export, and stored address-read methods. */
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
  readDistinctAddresses: (
    options: Readonly<{
      tableName: string;
      addressColumnOriginalNames: readonly string[];
      datasetDuckDbLease: DatasetDuckDbLease;
    }>,
  ) => Promise<DistinctAddresses>;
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
