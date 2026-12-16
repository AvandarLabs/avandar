import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  duckDbDescribeColumnTypeToSniffable,
  SNIFF_CSV_MAX_ROWS,
} from "@etl/NodeDuckDb/DuckDbSniffableDataType";
import duckdb from "duckdb";
import type { DuckDbSniffableDataType } from "@etl/NodeDuckDb/DuckDbSniffableDataType";

type UnknownRow = Record<string, unknown>;

/** Returns SQL result rows for `NodeDuckDb.runRawQuery`. */
function _connectionAll(options: {
  connection: duckdb.Connection;
  sql: string;
}): Promise<duckdb.TableData> {
  return new Promise((resolve, reject) => {
    options.connection.all(
      options.sql,
      (err: duckdb.DuckDbError | null, rows: duckdb.TableData) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(rows);
      },
    );
  });
}

/**
 * Resolves after SQL execution for `NodeDuckDb.execSQL`,
 * `NodeDuckDb.readCsvIntoView`, and
 * `NodeDuckDb.exportTableOrViewAsZSTDParquetBlob`.
 */
function _connectionExec(options: {
  connection: duckdb.Connection;
  sql: string;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    options.connection.exec(options.sql, (err: duckdb.DuckDbError | null) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

/** Resolves after closing the connection for `NodeDuckDb.close`. */
function _connectionClose(connection: duckdb.Connection): Promise<void> {
  return new Promise((resolve, reject) => {
    connection.close((err: duckdb.DuckDbError | null) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

/** Resolves after closing the database for `NodeDuckDb.close`. */
function _databaseClose(db: duckdb.Database): Promise<void> {
  return new Promise((resolve, reject) => {
    db.close((err: duckdb.DuckDbError | null) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

function _quoteIdentifier(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function _escapeSQLSingleQuotedString(value: string): string {
  return value.replace(/'/g, "''");
}

function _normalizeCellValue(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number(value);
  }
  return value;
}

function _normalizeRow(row: UnknownRow): UnknownRow {
  const entries = Object.entries(row).map(([key, cell]) => {
    return [key, _normalizeCellValue(cell)] as const;
  });
  return Object.fromEntries(entries);
}

function _applyParams({
  queryString,
  params,
}: {
  queryString: string;
  params: Record<string, string | number | bigint | undefined> | undefined;
}): string {
  if (!params) {
    return queryString;
  }
  return Object.entries(params).reduce((current, [paramName, argValue]) => {
    if (argValue === undefined) {
      return current;
    }
    return current.replace(
      new RegExp(`\\$${paramName}\\$`, "g"),
      String(argValue),
    );
  }, queryString);
}

/** Public type for node duck db read CSV column. */
export type NodeDuckDbReadCsvColumn = Readonly<{
  name: string;
  /** DuckDB type for `read_csv` `columns={...}` casts. */
  type: DuckDbSniffableDataType;
}>;

/**
 * One column from {@link NodeDuckDb.sniffCsv} (name plus sniffable type).
 */
export type NodeDuckDbSniffCsvColumn = Readonly<{
  name: string;
  type: DuckDbSniffableDataType;
}>;

/** Inputs accepted by node duck db read CSV into view. */
export type NodeDuckDbReadCsvIntoViewOptions = Readonly<{
  /** Absolute or relative path to the CSV file on disk. */
  csvPath: string;
  /** Name of the view to create in the `main` schema. */
  viewName: string;
  /**
   * When set, passed to `read_csv` as `columns={...}`; when omitted, types are
   * inferred (`auto_detect` applies).
   */
  columns?: readonly NodeDuckDbReadCsvColumn[];
  autoDetect?: boolean;
  header?: boolean;
  skip?: number;
  delimiter?: string;
}>;

/** Summary metadata returned by `NodeDuckDb.summarizeParquetFile`. */
export type NodeDuckDbParquetSummary = Readonly<{
  rowCount: number;
  columnNames: readonly string[];
  /** Parallel `column_type` strings from `DESCRIBE`. */
  columnTypeDescriptions: readonly string[];
}>;

/**
 * Thin Node.js wrapper around the `duckdb` native bindings: raw SQL, CSV
 * views, and ZSTD Parquet export (DuckDB `COMPRESSION ZSTD`). Created by
 * {@link createNodeDuckDb}.
 */
export type NodeDuckDb = Readonly<{
  /**
   * Runs a SQL string and returns result rows as plain objects.
   *
   * Optional `$paramName$` placeholders are replaced with `String(value)` from
   * `params` (same idea as `DuckDbClient.runRawQuery`).
   */
  runRawQuery: <RowObject extends UnknownRow = UnknownRow>(
    queryString: string,
    options?: {
      params?: Record<string, string | number | bigint | undefined>;
    },
  ) => Promise<readonly RowObject[]>;

  /** Executes SQL without returning rows (DDL, COPY, etc.). */
  execSQL: (sql: string) => Promise<void>;

  /**
   * Infers column names and types using DuckDB `sniff_csv` (CSV sniffer), with
   * `sample_size` set to {@link SNIFF_CSV_MAX_ROWS}. Passes `header=true` so
   * the first row is always treated as the header (avoids `column0`-style
   * names when auto-detect misclassifies the file).
   */
  sniffCsv: (options: {
    csvPath: string;
  }) => Promise<readonly NodeDuckDbSniffCsvColumn[]>;

  /** Creates or replaces a view that reads a CSV via `read_csv`. */
  readCsvIntoView: (options: NodeDuckDbReadCsvIntoViewOptions) => Promise<void>;

  /**
   * Writes a table or view to a temporary Parquet file with ZSTD compression
   * and returns the file bytes.
   */
  exportTableOrViewAsZSTDParquetBlob: (
    tableOrViewName: string,
  ) => Promise<Uint8Array>;

  /**
   * Row count, column names, and DuckDB `DESCRIBE` column types for a Parquet
   * file on disk.
   */
  summarizeParquetFile: (
    parquetPath: string,
  ) => Promise<NodeDuckDbParquetSummary>;

  /** Closes the connection and database handle. */
  close: () => Promise<void>;
}>;

function _buildReadCsvSql(options: NodeDuckDbReadCsvIntoViewOptions): string {
  const {
    csvPath,
    viewName,
    columns,
    autoDetect = true,
    header,
    skip,
    delimiter,
  } = options;
  const pathLiteral = _escapeSQLSingleQuotedString(csvPath);
  const parts: string[] = [
    `auto_detect=${autoDetect}`,
    `encoding='utf-8'`,
    `strict_mode=false`,
    `null_padding=true`,
    `parallel=false`,
  ];
  if (header !== undefined) {
    parts.push(`header=${header}`);
  }
  if (skip !== undefined) {
    parts.push(`skip=${skip}`);
  }
  if (delimiter !== undefined) {
    parts.push(`delim='${_escapeSQLSingleQuotedString(delimiter)}'`);
  }
  if (columns !== undefined && columns.length > 0) {
    const columnMap = columns
      .map((col) => {
        return (
          `'${_escapeSQLSingleQuotedString(col.name)}': ` +
          `'${_escapeSQLSingleQuotedString(col.type)}'`
        );
      })
      .join(", ");
    parts.push(`columns={${columnMap}}`);
  }
  const viewIdent = _quoteIdentifier(viewName);
  return (
    `CREATE OR REPLACE VIEW ${viewIdent} AS ` +
    `SELECT * FROM read_csv('${pathLiteral}', ${parts.join(", ")});`
  );
}

async function _runRawQuery<RowObject extends UnknownRow = UnknownRow>({
  connection,
  queryString,
  options,
}: {
  connection: duckdb.Connection;
  queryString: string;
  options?: {
    params?: Record<string, string | number | bigint | undefined>;
  };
}): Promise<readonly RowObject[]> {
  const sql = _applyParams({ queryString, params: options?.params });
  const rows = await _connectionAll({ connection, sql });
  return rows.map((row) => {
    return _normalizeRow(row as UnknownRow) as RowObject;
  });
}

async function _sniffCsv({
  connection,
  options,
}: {
  connection: duckdb.Connection;
  options: { csvPath: string };
}): Promise<readonly NodeDuckDbSniffCsvColumn[]> {
  const pathLiteral = _escapeSQLSingleQuotedString(options.csvPath);
  const sampleSize = String(SNIFF_CSV_MAX_ROWS);
  const sql =
    `SELECT * FROM sniff_csv('${pathLiteral}', ` +
    `header=true, sample_size=${sampleSize})`;
  const rows = await _runRawQuery<{
    Columns: ReadonlyArray<{ name: string; type: string }>;
  }>({ connection, queryString: sql });
  const sniffRow = rows[0];
  if (!sniffRow?.Columns) {
    return [];
  }
  return sniffRow.Columns.map((column) => {
    return {
      name: column.name,
      type: duckDbDescribeColumnTypeToSniffable(column.type),
    };
  });
}

async function _exportTableOrViewAsZSTDParquetBlob(options: {
  connection: duckdb.Connection;
  tableOrViewName: string;
}): Promise<Uint8Array> {
  const tmpDir = await mkdtemp(join(tmpdir(), "node-duckdb-"));
  const outPath = join(tmpDir, `${randomUUID()}.parquet`);
  const outLiteral = _escapeSQLSingleQuotedString(outPath);
  const relIdent = _quoteIdentifier(options.tableOrViewName);
  const copySQL =
    `COPY ${relIdent} TO '${outLiteral}' ` +
    `(FORMAT PARQUET, COMPRESSION ZSTD);`;
  try {
    await _connectionExec({ connection: options.connection, sql: copySQL });
    const fileBytes = await readFile(outPath);
    return new Uint8Array(fileBytes);
  } finally {
    await rm(tmpDir, { force: true, recursive: true });
  }
}

async function _summarizeParquetFile({
  connection,
  parquetPath,
}: {
  connection: duckdb.Connection;
  parquetPath: string;
}): Promise<NodeDuckDbParquetSummary> {
  const escaped = _escapeSQLSingleQuotedString(parquetPath);
  const countRows = await _runRawQuery<{ c: bigint | number }>({
    connection,
    queryString: `SELECT COUNT(*)::BIGINT AS c FROM read_parquet('${escaped}')`,
  });
  const describeRows = await _runRawQuery<{
    column_name: string;
    column_type: string;
  }>({
    connection,
    queryString: `DESCRIBE SELECT * FROM read_parquet('${escaped}')`,
  });
  const firstCount = countRows[0]?.c;
  const rowCount =
    typeof firstCount === "bigint"
      ? Number(firstCount)
      : Number(firstCount ?? 0);
  const columnNames = describeRows.map((row) => {
    return row.column_name;
  });
  const columnTypeDescriptions = describeRows.map((row) => {
    return row.column_type;
  });
  return { rowCount, columnNames, columnTypeDescriptions };
}

/**
 * Creates a thin Node.js wrapper around the `duckdb` native bindings.
 *
 * @param options.databasePath DuckDB file path, or `:memory:` (default).
 */
export function createNodeDuckDb(options?: {
  databasePath?: string;
}): NodeDuckDb {
  const path = options?.databasePath ?? ":memory:";
  const db = new duckdb.Database(path);
  const connection = db.connect();

  return {
    runRawQuery: (queryString, queryOptions) => {
      return _runRawQuery({ connection, queryString, options: queryOptions });
    },
    execSQL: (sql) => {
      return _connectionExec({ connection, sql });
    },
    sniffCsv: (sniffOptions) => {
      return _sniffCsv({ connection, options: sniffOptions });
    },
    readCsvIntoView: async (readOptions) => {
      await _connectionExec({ connection, sql: _buildReadCsvSql(readOptions) });
    },
    exportTableOrViewAsZSTDParquetBlob: (tableOrViewName) => {
      return _exportTableOrViewAsZSTDParquetBlob({
        connection,
        tableOrViewName,
      });
    },
    summarizeParquetFile: (parquetPath) => {
      return _summarizeParquetFile({ connection, parquetPath });
    },
    close: async () => {
      await _connectionClose(connection);
      await _databaseClose(db);
    },
  };
}
