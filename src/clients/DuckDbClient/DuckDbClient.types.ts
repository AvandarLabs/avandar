import type { DuckDbDataType } from "$/models/datasets/DatasetColumn/DuckDbDataTypes";
import type { DuckDbQueryAggregationTypeT } from "$/models/queries/QueryAggregationType/QueryAggregationType.types";
import type { UUID } from "@avandar/utils";

export type {
  DuckDbSpatialAvailability, // oxfmt-ignore
} from "@/clients/DuckDbClient/DuckDbSpatialAvailability/DuckDbSpatialAvailability";

/** The CSV Reject Scans Table returns the following information: */
export type DuckDbScan = {
  /** The internal ID used in DuckDB to represent that scanner */
  scan_id: bigint;
  /**
   * A scanner might happen over multiple files, so the file_id
   * represents a unique file in a scanner
   */
  file_id: bigint;
  /** The file path */
  file_path: string;
  /** The delimiter used e.g., ; */
  delimiter: string;
  /** The quote used e.g., " */
  quote: string;
  /** The escape used e.g., " */
  escape: string;
  /** The newline delimiter used e.g., \r\n */
  newline_delimiter: string;
  /** If any rows were skipped from the top of the file */
  skip_rows: number;
  /** If the file has a header */
  has_header: boolean;
  /** The schema of the file (i.e., all column names and types) */
  columns: string;
  /** The format used for date types */
  date_format: string;
  /** The format used for timestamp types */
  timestamp_format: string;
  /** Any extra scanner parameters manually set by the user */
  user_arguments: string;
};

/** The CSV Reject Errors Table returns the following information: */
export type DuckDbRejectedRow = {
  /**
   * The internal ID used in DuckDB to represent that scanner, used to join
   * with reject scans tables
   */
  scan_id: bigint;
  /**
   * The file_id represents a unique file in a scanner, used to join with
   * reject scans tables
   */
  file_id: bigint;
  /** Line number, from the CSV File, where the error occurred */
  line: bigint;
  /** Byte Position of the start of the line, where the error occurred */
  line_byte_position: bigint;
  /** Byte Position where the error occurred */
  byte_position: bigint;
  /** If the error happens in a specific column, the index of the column */
  column_idx: bigint;
  /** If the error happens in a specific column, the name of the column */
  column_name: string;
  /** The type of the error that happened */
  error_type: string;
  /** The original CSV line */
  csv_line: string;
  /** The error message produced by DuckDB */
  error_message: string;
};

/** Public type for load CSV errors. */
export type LoadCsvErrors = {
  rejectedScans: DuckDbScan[];
  rejectedRows: DuckDbRejectedRow[];
};

/** Schema for a column as returned by DuckDB's DESCRIBE statement. */
export type DuckDbColumnSchema = {
  /** The name of the column */
  column_name: string;
  /** The data type of the column (e.g. VARCHAR, INTEGER, etc.) */
  column_type: DuckDbDataType;
  /** The default value for the column, if any */
  default: unknown;
  /** Any extra information about the column (usually null) */
  extra: null;
  /**
   * Key information for the column (e.g. 'PRI' if primary key, otherwise null).
   * DuckDB does not always populate this field.
   */
  key: string | null;
  /** Indicates if the column can contain NULL values ("YES" or "NO") */
  null: "YES" | "NO";
};

/**
 * Safe outcome reported by `loadParquet` when a location join was requested:
 * `"joined"` when every required stored input existed and joined views were
 * created, or `"missing-inputs"` when physical drift skipped the join.
 */
export type DuckDbLocationLoadStatus = "joined" | "missing-inputs";

/** Result returned by duck db load parquet. */
export type DuckDbLoadParquetResult = {
  /** Unique identifier for this load operation */
  id: UUID;
  /** The name of the parquet file */
  name: string;
  /** The number of rows that successfully parsed */
  numRows: number;
  /** The inferred schema of the CSV file */
  columns: DuckDbColumnSchema[];
  /** Present when a location join was requested. Omitted on plain loads. */
  locationLoadStatus?: DuckDbLocationLoadStatus;
};

/**
 * Result of loading an Excel `.xlsx` workbook via DuckDB `read_xlsx`.
 * DuckDB does not support legacy `.xls` (BIFF) workbooks.
 */
export type DuckDbLoadXlsxResult = {
  type: "xlsx";
  /** Unique identifier for this load operation */
  id: UUID;
  /** The DuckDB view that exposes the loaded sheet */
  tableName: string;
  /** Same as `tableName`; mirrors `DuckDbLoadCsvResult.csvName`. */
  xlsxName: string;
  /** Number of rows loaded */
  numRows: number;
  /** Inferred column schema */
  columns: DuckDbColumnSchema[];
  /**
   * Worksheet name passed to `read_xlsx`, or `undefined` when the first
   * sheet was loaded.
   */
  sheet: string | undefined;
  /**
   * The transcoded parquet bytes for the loaded sheet. Streamed directly out
   * of `read_xlsx` without ever materializing the workbook as a DuckDB
   * TABLE, so the peak memory cost is bounded by the output parquet size
   * (not the workbook size). Callers persist this Blob (e.g. into
   * IndexedDB) instead of re-running the conversion later.
   */
  parquetData: Blob;
};

/** Result returned by duck db load CSV. */
export type DuckDbLoadCsvResult = {
  type: "csv";
  /** Unique identifier for this load operation */
  id: UUID;
  /** The name of the CSV file */
  csvName: string;
  /** The number of rows that successfully parsed */
  numRows: number;
  /** The inferred schema of the CSV file */
  columns: DuckDbColumnSchema[];
  /** The number of rows that were rejected */
  numRejectedRows: number;
  /** The errors that occurred while loading the CSV file */
  errors: LoadCsvErrors;
  /**
   * The sniffed CSV file information. This is the result of DuckDB's
   * auto-detection. It may not be completely accurate.
   */
  csvSniff: DuckDbCsvSniffResult;

  /** The name of the DuckDB view exposing the loaded CSV data */
  tableName: string;

  /**
   * The transcoded parquet bytes for the loaded CSV. Streamed directly out
   * of `read_csv` without ever materializing the CSV as a DuckDB TABLE, so
   * peak memory is bounded by the output parquet size (not the input CSV
   * size). Callers persist this Blob (e.g. into IndexedDB) instead of
   * re-running the conversion later.
   */
  parquetData: Blob;
};

/** Result returned by duck db CSV sniff. */
export type DuckDbCsvSniffResult = {
  /** Example: `,` */
  Delimiter: string;
  /** Quote character. E.g. `"` */
  Quote: string;
  /** Escape character. E.g. `\` */
  Escape: string;
  /** Newline delimiter. E.g. `\r\n` */
  NewLineDelimiter: string;
  /** Comment character. E.g. `#` */
  Comment: string;
  /** Number of rows to skip at the start of the file */
  SkipRows: number;
  /** Whether the CSV has a header */
  HasHeader: boolean;
  /** The columns of the CSV file */
  Columns: Array<{ name: string; type: DuckDbDataType }>;
  /** The date format of the CSV file. E.g. `%d/%m/%Y` */
  DateFormat: string | null;
  /** The timestamp format of the CSV file. E.g. `%Y-%m-%dT%H:%M:%S.%f` */
  TimestampFormat: string | null;
  /**
   * Any extra arguments manually set by the user, returned as a string.
   * E.g. `"ignore_errors=true"`
   */
  UserArguments: string;
  /**
   * Prompt ready to be used to read the CSV.
   * E.g. `"FROM read_csv('my_file.csv', auto_detect=false, delim=',', ...)"`
   */
  Prompt: string;

  /**
   * The table name holding the loaded CSV data.
   * NOTE: given that a CSV sniff operation can be run separately from
   * actually loading the data, the `table_name` may not actually exist yet.
   * In that case, this `table_name` represents the table name that would be
   * used if the data were loaded.
   */
  table_name: string;
};

/** Public type for duck db structured query. */
export type DuckDbStructuredQuery = {
  tableName: string;
  selectColumnNames?: readonly string[] | "*";
  groupByColumnNames?: readonly string[];
  orderByColumnName?: string | undefined;
  orderByDirection?: "asc" | "desc";

  /**
   * Aggregations to apply to the selected fields.
   *
   * **NOTE**: Key is the column name.
   */
  aggregations?: Record<string, DuckDbQueryAggregationTypeT>;
  offset?: number;
  limit?: number;

  /**
   * If true, timestamps will be cast to ISO strings before returning.
   * Otherwise, they will be returned as numbers.
   */
  castTimestampsToISO?: boolean;
};

/**
 * An object representing a row with unknown column types.
 * This is very similar to `UnknownObject` except that keys can only be strings.
 */
export type UnknownRow = Record<string, unknown>;
