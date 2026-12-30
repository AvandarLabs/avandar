import { MIMEType, prop } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { TRUSTED_INTERNAL_SQL } from "@/clients/DuckDbClient/duckDbClientOperations";
import { makeXlsxColumnNamesFromHeaders } from "@/clients/DuckDbClient/xlsxParse/makeXlsxColumnNamesFromHeaders/makeXlsxColumnNamesFromHeaders";
import { readXlsxPackage } from "@/clients/DuckDbClient/xlsxParse/readXlsxPackage/readXlsxPackage";
import { scanXlsxSheet } from "@/clients/DuckDbClient/xlsxParse/scanXlsxSheet/scanXlsxSheet";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { XlsxSql } from "@/clients/DuckDbClient/xlsxParse/XlsxSql";
import { XlsxRowsToSkip } from "@/utils/xlsx/XlsxRowsToSkip";
import type {
  DuckDbColumnSchema,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";
import type { DuckDbClientOperations } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { XlsxPackage } from "@/clients/DuckDbClient/xlsxParse/readXlsxPackage/readXlsxPackage";
import type { XlsxTableSource } from "@/clients/DuckDbClient/xlsxParse/XlsxSql";
import type * as duckdb from "@duckdb/duckdb-wasm";

/** The largest workbook file an import accepts. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

/** Options for `DuckDbClient.sniffXlsx`. */
export type SniffXlsxOptions = {
  file: File;
  /** The worksheet to read, or `undefined` for the first one. */
  sheet?: string;
  hasHeader?: boolean;
  rowsToSkip?: number;
  maxPreviewRows: number;
  /** The physical column names of the saved dataset this must match. */
  expectedOriginalNames?: readonly string[];
  signal?: AbortSignal;
};

/** One worksheet table, converted to Parquet and ready to preview or load. */
export type PreparedXlsx = {
  /** Every worksheet name, in tab order. */
  sheets: string[];
  /** The worksheet that was read. */
  defaultSheet: string;
  columns: DuckDbColumnSchema[];
  previewRows: UnknownRow[];
  rowCount: number;
  /** The converted table, or `undefined` when there are no data rows. */
  parquetData: Blob | undefined;
};

type PreparedTable = Omit<PreparedXlsx, "defaultSheet" | "sheets">;

type Client = Pick<
  DuckDbClientOperations,
  | "closeConnection"
  | "connect"
  | "ensureExcel"
  | "getDb"
  | "logger"
  | "recoverDb"
  | "runRawQuery"
>;

type Options = SniffXlsxOptions & { client: Client };

/** One conversion's open connection and what it converts. */
type Conversion = {
  options: Readonly<Options>;
  source: XlsxTableSource;
  db: duckdb.AsyncDuckDB;
  conn: duckdb.AsyncDuckDBConnection;
};

function _assertXlsxFile(file: File): void {
  const name = file.name.toLowerCase();
  if (!name.endsWith(".xlsx")) {
    throw new XlsxImportError({
      code: name.endsWith(".xls") ? "legacy-xls" : "not-a-workbook",
    });
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new XlsxImportError({ code: "file-too-large" });
  }
}

function _makeColumns({
  source,
  names,
}: {
  source: XlsxTableSource;
  names: readonly string[];
}): DuckDbColumnSchema[] {
  return source.table.columns.map((column, index) => {
    return {
      column_name: names[index]!,
      column_type: column.type,
      null: "YES",
      key: null,
      default: null,
      extra: null,
    };
  });
}

function _runSql({
  conversion,
  sql,
}: {
  conversion: Conversion;
  sql: string;
}): Promise<{ data: UnknownRow[] }> {
  const { client, signal } = conversion.options;
  return client.runRawQuery<UnknownRow>(sql, {
    conn: conversion.conn,
    signal,
    [TRUSTED_INTERNAL_SQL]: true,
  });
}

async function _readNames(conversion: Conversion): Promise<string[]> {
  const { source, options } = conversion;
  const { expectedOriginalNames } = options;
  const letters = source.table.columns.map(prop("letters"));
  if (source.table.headerRow === undefined) {
    return makeXlsxColumnNamesFromHeaders({
      headers: letters,
      expectedOriginalNames,
    });
  }
  const { data } = await _runSql({
    conversion,
    sql: XlsxSql.makeHeaderSqlFromSource(source),
  });
  return makeXlsxColumnNamesFromHeaders({
    headers: letters.map((letter) => {
      return String(data[0]?.[letter] ?? "");
    }),
    expectedOriginalNames,
  });
}

async function _readPreviewRows({
  conversion,
  columns,
  parquetPath,
}: {
  conversion: Conversion;
  columns: readonly DuckDbColumnSchema[];
  parquetPath: string;
}): Promise<UnknownRow[]> {
  const { maxPreviewRows } = conversion.options;
  if (maxPreviewRows === 0) {
    return [];
  }
  const { data } = await _runSql({
    conversion,
    sql: XlsxSql.makePreviewSqlFromParquet({
      parquetPath,
      columns,
      maxPreviewRows,
    }),
  });
  return data;
}

/**
 * Closes the connection and drops the files, each even if another fails.
 *
 * DuckDB keeps a cancelled query, and the files it reads, until the
 * connection runs another one. Closing the connection is not enough.
 */
async function _releaseFiles({
  conversion,
  paths,
}: {
  conversion: Conversion;
  paths: readonly string[];
}): Promise<void> {
  const { conn, db, options } = conversion;
  const { client, signal } = options;
  const ended = signal?.aborted
    ? await Promise.allSettled([conn.query("SELECT 1")])
    : [];
  const closed = await Promise.allSettled([client.closeConnection(conn)]);
  const dropped = await Promise.allSettled(
    paths.map((path) => {
      return db.dropFile(path);
    }),
  );
  [...ended, ...closed, ...dropped].forEach((result) => {
    if (result.status === "rejected") {
      client.logger.log("XLSX staging cleanup failed", result.reason);
    }
  });
}

async function _copySourceToParquet({
  conversion,
  names,
  kindsPath,
  parquetPath,
}: {
  conversion: Conversion;
  names: readonly string[];
  kindsPath: string;
  parquetPath: string;
}): Promise<void> {
  const { db, source } = conversion;
  const cellKinds = XlsxSql.makeCellKindsFileFromTable(source.table);
  if (cellKinds) {
    await db.registerFileBuffer(kindsPath, cellKinds);
  }
  const cellKindsPath = cellKinds && kindsPath;
  await _runSql({
    conversion,
    sql: XlsxSql.makeCopySqlFromSource({
      source,
      names,
      cellKindsPath,
      parquetPath,
    }),
  });
}

async function _writeParquet({
  conversion,
  bytes,
  kindsPath,
  parquetPath,
}: {
  conversion: Conversion;
  bytes: Uint8Array;
  kindsPath: string;
  parquetPath: string;
}): Promise<PreparedTable> {
  const { db, options, source } = conversion;
  const { signal } = options;
  await db.registerFileBuffer(source.workbookPath, bytes);
  const names = await _readNames(conversion);
  await _copySourceToParquet({ conversion, names, kindsPath, parquetPath });
  const columns = _makeColumns({ source, names });
  const previewRows = await _readPreviewRows({
    conversion,
    columns,
    parquetPath,
  });
  signal?.throwIfAborted();
  // DuckDB returns a view over its own copy of the bytes. Blob takes a
  // snapshot of that view, so another full-size copy here is redundant.
  const parquetBuffer = (await db.copyFileToBuffer(
    parquetPath,
  )) as Uint8Array<ArrayBuffer>;
  signal?.throwIfAborted();
  return {
    columns,
    previewRows,
    rowCount: source.table.rowCount,
    parquetData: new Blob([parquetBuffer], {
      type: MIMEType.APPLICATION_PARQUET,
    }),
  };
}

async function _convertTable({
  options,
  bytes,
  source,
}: {
  options: Readonly<Options>;
  bytes: Uint8Array;
  source: XlsxTableSource;
}): Promise<PreparedTable> {
  const { client } = options;
  const kindsPath = `${uuid()}__xlsx_kinds.csv`;
  const parquetPath = `${uuid()}__xlsx.parquet`;
  const db = await client.getDb();
  const conversion = { options, source, db, conn: await client.connect() };
  try {
    return await _writeParquet({ conversion, bytes, kindsPath, parquetPath });
  } finally {
    await _releaseFiles({
      conversion,
      paths: [source.workbookPath, kindsPath, parquetPath],
    });
  }
}

async function _assertExcelReady(options: Readonly<Options>): Promise<void> {
  const isExcelReady = await options.client.ensureExcel();
  options.signal?.throwIfAborted();
  if (!isExcelReady) {
    throw new XlsxImportError({ code: "reader-unavailable" });
  }
}

async function _convertTableWithRecovery({
  options,
  bytes,
  source,
}: {
  options: Readonly<Options>;
  bytes: Uint8Array;
  source: XlsxTableSource;
}): Promise<PreparedTable> {
  try {
    return await _convertTable({ options, bytes, source });
  } catch (error) {
    if (error instanceof XlsxImportError) {
      throw error;
    }
    const isReset = await options.client.recoverDb();
    options.signal?.throwIfAborted();
    if (isReset) {
      throw new XlsxImportError({ code: "not-a-workbook", cause: error });
    }
    throw error;
  }
}

async function _prepareTable({
  options,
  bytes,
  workbook,
  sheet,
}: {
  options: Readonly<Options>;
  bytes: Uint8Array;
  workbook: XlsxPackage;
  sheet: XlsxPackage["sheets"][number];
}): Promise<PreparedTable> {
  const table = await scanXlsxSheet({
    bytes,
    sheetPath: sheet.path,
    workbook,
    hasHeader: options.hasHeader ?? true,
    rowsToSkip: XlsxRowsToSkip.makeNormalizedXlsxRowsToSkipFromParseInput(
      options.rowsToSkip,
    ),
    expectedColumnCount: options.expectedOriginalNames?.length,
    signal: options.signal,
  });
  if (!table) {
    return {
      columns: [],
      previewRows: [],
      rowCount: 0,
      parquetData: undefined,
    };
  }
  await _assertExcelReady(options);
  return _convertTableWithRecovery({
    options,
    bytes,
    source: {
      workbookPath: `${uuid()}__workbook.xlsx`,
      sheetName: sheet.name,
      isDate1904: workbook.isDate1904,
      table,
    },
  });
}

/**
 * Reads one worksheet of a workbook: its columns, its first rows, and the
 * whole table as Parquet.
 *
 * The scan finds the table and its types, and DuckDB reads and converts every
 * value. The preview comes from the Parquet that will be stored, so the two
 * cannot differ. Called through `DuckDbClient.sniffXlsx`, and by
 * `DuckDbXlsxLoad` for a workbook that was not prepared first.
 *
 * @throws XlsxImportError when the workbook cannot be imported.
 */
export async function sniffXlsx(
  options: Readonly<Options>,
): Promise<PreparedXlsx> {
  _assertXlsxFile(options.file);
  options.signal?.throwIfAborted();
  const bytes = new Uint8Array(await options.file.arrayBuffer());
  options.signal?.throwIfAborted();
  const workbook = readXlsxPackage(bytes);
  const sheet = workbook.sheets.find(({ name }) => {
    return options.sheet === undefined || name === options.sheet;
  });
  if (!sheet) {
    throw new XlsxImportError({ code: "sheet-missing" });
  }
  return {
    sheets: workbook.sheets.map(prop("name")),
    defaultSheet: sheet.name,
    ...(await _prepareTable({ options, bytes, workbook, sheet })),
  };
}
