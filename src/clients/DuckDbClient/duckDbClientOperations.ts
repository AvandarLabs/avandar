import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  DatasetDuckDbLease,
  PublicSnapshotDuckDbOwner,
} from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbColumnSchema,
  DuckDbLoadParquetResult,
  DuckDbStructuredQuery,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { ILogger } from "@avandar/logger";
import type * as duckdb from "@duckdb/duckdb-wasm";

/**
 * Marks SQL that this module built itself, so the fail-closed analyzer may
 * accept a source it cannot inspect. Never set this for caller-supplied SQL.
 */
export const TRUSTED_INTERNAL_SQL: unique symbol = Symbol(
  "TRUSTED_INTERNAL_SQL",
);

/**
 * Replaces caught DuckDB execution errors with a generic message before
 * logging and rejecting, so row values or staged file contents embedded in
 * engine diagnostics never leak to logs or callers.
 *
 * Used by internal DuckDB operations that import or read sensitive data such
 * as found locations or dataset addresses.
 */
export const SANITIZE_RAW_QUERY_ERRORS: unique symbol = Symbol(
  "SANITIZE_RAW_QUERY_ERRORS",
);

/**
 * Marks a `dropTableViewAndFile` call as the opening drop of a joined Parquet
 * reload, leaving the dataset's tracked location lookup for the reload itself
 * to replace on its active connection.
 */
export const PRESERVE_LOCATION_LOOKUP_FOR_RELOAD: unique symbol = Symbol(
  "PRESERVE_LOCATION_LOOKUP_FOR_RELOAD",
);

/** Options accepted by `DuckDbClient.dropTableViewAndFile`. */
export type DuckDbDropTableViewAndFileOptions = {
  tableOrViewName: string;
  datasetDuckDbLease?: DatasetDuckDbLease;
  [PRESERVE_LOCATION_LOOKUP_FOR_RELOAD]?: true;
};

/** Options accepted by `DuckDbClient.runRawQuery`. */
export type RawQueryOptions = {
  params?: Record<string, string | number | bigint | undefined>;
  returnType?: "parquet" | "js";
  conn?: duckdb.AsyncDuckDBConnection;
  datasetDuckDbLease?: DatasetDuckDbLease;
  datasetTableReadMode?: "public" | "workspace";
  publicSnapshotDuckDbOwner?: PublicSnapshotDuckDbOwner;
  signal?: AbortSignal;
  [TRUSTED_INTERNAL_SQL]?: true;
  [SANITIZE_RAW_QUERY_ERRORS]?: true;
};

/** The overloaded shape of `DuckDbClient.runRawQuery`. */
export type DuckDbRunRawQuery = {
  <RowObject extends UnknownRow = UnknownRow>(
    queryString: string,
    options?: RawQueryOptions & { returnType?: "js" },
  ): Promise<QueryResult.T<RowObject>>;
  (
    queryString: string,
    options?: RawQueryOptions & { returnType: "parquet" },
  ): Promise<Blob>;
};

/**
 * Output column names appended to a dataset's views for its found locations.
 * Supplied by callers of `loadParquet` and quoted as SQL aliases when building
 * the joined view projections.
 */
export type DuckDbLocationColumnNames = Readonly<{
  latitude: string;
  longitude: string;
  locationMatch: string;
}>;

/**
 * Found-location lookup specification passed to `loadParquet` so a dataset's
 * public and row-numbered views join coordinates onto each stored row.
 *
 * `addressKeySql` is constructed only from quoted stored column names,
 * `lookupCsvText` carries the file-backed CSV payload for DuckDB `read_csv`,
 * and `lookupRowCount` records how many lookup rows the CSV contains.
 */
export type DuckDbLocationJoin = Readonly<{
  addressKeySql: string;
  lookupCsvText: string;
  lookupRowCount: number;
  outputColumnNames: DuckDbLocationColumnNames;
}>;

/** Options for loading a parquet blob as a bare DuckDB table. */
export type DuckDbLoadParquetOptions = {
  tableName: string;
  blob: Blob;
  columnReplacements?: Record<
    string,
    {
      alias?: string;
      dataType?: DuckDbDataType;
      /** Set for a converted column: its values are translated as it loads. */
      valueMapping?: ColumnConversion.T;
      /** The cast for a converted column's keep-original copy, if any. */
      originalCopyDataType?: DuckDbDataType;
    }
  >;
  /** Optional found-location lookup join applied to the dataset's views. */
  locationJoin?: DuckDbLocationJoin;
  datasetDuckDbLease?: DatasetDuckDbLease;
};

/**
 * The client operations that extracted DuckDB units call back into.
 *
 * The client builds this fresh for every call so that a test double installed
 * on the client instance is picked up rather than an earlier bound method.
 */
export type DuckDbClientOperations = {
  closeConnection: (conn: duckdb.AsyncDuckDBConnection) => Promise<void>;
  connect: () => Promise<duckdb.AsyncDuckDBConnection>;
  /** Loads the `excel` extension `read_xlsx` needs. Fetched once per page. */
  ensureExcel: () => Promise<boolean>;
  dropTableViewAndFile: (
    options: Readonly<DuckDbDropTableViewAndFileOptions>,
  ) => Promise<void>;
  exportTableAsParquet: (
    tableOrViewName: string,
    conn?: duckdb.AsyncDuckDBConnection,
  ) => Promise<Blob>;
  getDb: () => Promise<duckdb.AsyncDuckDB>;
  getTableRowCount: (
    options: Readonly<{
      tableName: string;
      datasetDuckDbLease?: DatasetDuckDbLease;
    }>,
  ) => Promise<number>;
  getTableSchema: (
    options: Readonly<{
      tableName: string;
      datasetDuckDbLease?: DatasetDuckDbLease;
    }>,
  ) => Promise<DuckDbColumnSchema[]>;
  loadParquet: (
    options: Readonly<DuckDbLoadParquetOptions>,
  ) => Promise<DuckDbLoadParquetResult>;
  logger: ILogger;
  runRawQuery: DuckDbRunRawQuery;
  runStructuredQuery: <RowObject extends UnknownRow>(
    options: Readonly<DuckDbStructuredQuery>,
  ) => Promise<QueryResult.T<RowObject>>;
};
