import { matchLiteral } from "@avandar/utils";
import { quoteSqlIdentifier, quoteSqlLiteral } from "@avandar/utils/sql";
import { CELL_KIND } from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  XlsxTable,
  XlsxTableColumn,
} from "@/clients/DuckDbClient/xlsxParse/scanXlsxSheet/scanXlsxSheet";
import type { XlsxCellKind } from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";

const NEWLINE = "\n".charCodeAt(0);
const TIMESTAMP_TEXT = "'%Y-%m-%d %H:%M:%S.%g'";

/** The registered workbook, and the table the scan found in it. */
export type XlsxTableSource = {
  workbookPath: string;
  sheetName: string;
  isDate1904: boolean;
  table: XlsxTable;
};

/** Reads whole rows of the table as the text stored in the workbook. */
function _makeReadSql({
  source,
  firstRow,
  lastRow,
}: {
  source: XlsxTableSource;
  firstRow: number;
  lastRow: number;
}): string {
  const { columns } = source.table;
  const range = `${columns[0]!.letters}${firstRow}:${columns.at(-1)!.letters}${lastRow}`;
  return `read_xlsx(${quoteSqlLiteral(source.workbookPath)}, sheet = ${quoteSqlLiteral(source.sheetName)}, range = '${range}', header = false, all_varchar = true)`;
}

/**
 * Turns a stored date into a TIMESTAMP. A cell holds either an ISO date,
 * whose clock is kept as written, or a count of days. The 1900 system counts
 * a 29 February 1900 that never existed, so earlier days are off by one.
 */
function _makeTimestampSql({
  value,
  isDate1904,
}: {
  value: string;
  isDate1904: boolean;
}): string {
  const serial = `CAST(${value} AS DOUBLE)`;
  const days = isDate1904
    ? serial
    : `(${serial} + CASE WHEN ${serial} < 60 THEN 1 ELSE 0 END)`;
  const epoch = isDate1904 ? "1904-01-01" : "1899-12-30";
  return `CASE WHEN ${value} LIKE '____-__-__%' THEN CAST(regexp_replace(${value}, '(Z|[+-][0-9]{2}:[0-9]{2})$', '') AS TIMESTAMP) ELSE TIMESTAMP '${epoch}' + to_milliseconds(CAST(round(${days} * 86400000) AS BIGINT)) END`;
}

/** Writes a cell of one kind as the text a text column or a header shows. */
function _makeTextSql({
  value,
  kind,
  isDate1904,
}: {
  value: string;
  kind: XlsxCellKind;
  isDate1904: boolean;
}): string {
  const number = `CAST(${value} AS DOUBLE)`;
  const numberSql = `CASE WHEN ${number} = trunc(${number}) AND abs(${number}) <= ${Number.MAX_SAFE_INTEGER} THEN CAST(CAST(${number} AS BIGINT) AS VARCHAR) ELSE CAST(${number} AS VARCHAR) END`;
  return matchLiteral(kind, {
    [CELL_KIND.date]: () => {
      return `strftime(${_makeTimestampSql({ value, isDate1904 })}, '%Y-%m-%d')`;
    },
    [CELL_KIND.timestamp]: () => {
      return `strftime(${_makeTimestampSql({ value, isDate1904 })}, ${TIMESTAMP_TEXT})`;
    },
    [CELL_KIND.boolean]: () => {
      return `CASE WHEN ${value} IN ('1', 'true') THEN 'true' ELSE 'false' END`;
    },
    [CELL_KIND.number]: () => {
      return numberSql;
    },
    [CELL_KIND.measure]: () => {
      return numberSql;
    },
    [CELL_KIND.blank]: () => {
      return "CAST(NULL AS VARCHAR)";
    },
    // Excel writes a carriage return inside a cell as this escape.
    [CELL_KIND.text]: () => {
      return `replace(${value}, '_x000D_', chr(13))`;
    },
  });
}

/** Rewrites each cell of a text column by what that cell holds. */
function _makeMixedTextSql({
  value,
  kindSql,
  isDate1904,
}: {
  value: string;
  kindSql: string;
  isDate1904: boolean;
}): string {
  const branches = [
    CELL_KIND.blank,
    CELL_KIND.date,
    CELL_KIND.timestamp,
    CELL_KIND.boolean,
    CELL_KIND.number,
    CELL_KIND.measure,
  ].map((kind) => {
    return `WHEN '${kind}' THEN ${_makeTextSql({ value, kind, isDate1904 })}`;
  });
  const text = _makeTextSql({ value, kind: CELL_KIND.text, isDate1904 });
  return `CASE ${kindSql} ${branches.join(" ")} ELSE ${text} END`;
}

function _makeTypedCellSql({
  type,
  value,
  isDate1904,
}: {
  type: Exclude<XlsxTableColumn["type"], "VARCHAR">;
  value: string;
  isDate1904: boolean;
}): string {
  return matchLiteral(type, {
    BIGINT: () => {
      return `CAST(CAST(${value} AS DOUBLE) AS BIGINT)`;
    },
    DOUBLE: () => {
      return `CAST(${value} AS DOUBLE)`;
    },
    BOOLEAN: () => {
      return `${value} IN ('1', 'true')`;
    },
    DATE: () => {
      return `CAST(${_makeTimestampSql({ value, isDate1904 })} AS DATE)`;
    },
    TIMESTAMP: () => {
      return _makeTimestampSql({ value, isDate1904 });
    },
  });
}

function _makeCellSql({
  column,
  kindSql,
  isDate1904,
}: {
  column: XlsxTableColumn;
  kindSql: string | undefined;
  isDate1904: boolean;
}): string {
  const cell = quoteSqlIdentifier(column.letters);
  if (column.type === "VARCHAR") {
    return kindSql
      ? _makeMixedTextSql({ value: cell, kindSql, isDate1904 })
      : _makeTextSql({ value: cell, kind: CELL_KIND.text, isDate1904 });
  }
  // A cell with formatting but no value can arrive as an empty string.
  const value = `nullif(${cell}, '')`;
  const typedSql = _makeTypedCellSql({
    type: column.type,
    value,
    isDate1904,
  });
  return kindSql
    ? `CASE WHEN ${kindSql} = '${CELL_KIND.blank}' THEN NULL ELSE ${typedSql} END`
    : typedSql;
}

/** Reads the header row as text, one column per table column. */
function makeHeaderSqlFromSource(source: Readonly<XlsxTableSource>): string {
  const { columns, firstDataRow, headerRow, rowCount } = source.table;
  const headers = columns.map((column) => {
    const cell = quoteSqlIdentifier(column.letters);
    const text = _makeTextSql({
      value: cell,
      kind: column.headerKind,
      isDate1904: source.isDate1904,
    });
    return `${text} AS ${cell}`;
  });
  const rows = _makeReadSql({
    source,
    firstRow: headerRow!,
    lastRow: firstDataRow + rowCount - 1,
  });
  return `SELECT ${headers.join(", ")} FROM ${rows} LIMIT 1`;
}

/**
 * Lists what each cell holds, one line per data row, for columns that need
 * cell-kind masking or rewriting. Returns `undefined` when no column does.
 */
function makeCellKindsFileFromTable(
  table: Readonly<XlsxTable>,
): Uint8Array<ArrayBuffer> | undefined {
  const records = table.columns.flatMap((column) => {
    return column.cellKinds ? [column.cellKinds] : [];
  });
  if (records.length === 0) {
    return undefined;
  }
  const lineLength = records.length + 1;
  const lines = new Uint8Array(table.rowCount * lineLength).fill(NEWLINE);
  const blank = CELL_KIND.blank.charCodeAt(0);
  records.forEach((cellKinds, index) => {
    for (let row = 0; row < table.rowCount; row++) {
      lines[row * lineLength + index] = cellKinds[row] || blank;
    }
  });
  return lines;
}

/**
 * Converts the table to Parquet in one pass. Casts are strict, so a cell that
 * does not fit its column's type fails the import instead of becoming null.
 */
function makeCopySqlFromSource({
  source,
  names,
  cellKindsPath,
  parquetPath,
}: {
  source: XlsxTableSource;
  names: readonly string[];
  cellKindsPath: string | undefined;
  parquetPath: string;
}): string {
  const { columns, firstDataRow, rowCount } = source.table;
  let kindsRead = 0;
  const selected = columns.map((column, index) => {
    const kindSql = column.cellKinds
      ? `substr(cell_kinds, ${++kindsRead}, 1)`
      : undefined;
    const cell = _makeCellSql({
      column,
      kindSql,
      isDate1904: source.isDate1904,
    });
    return `${cell} AS ${quoteSqlIdentifier(names[index]!)}`;
  });
  const rows = _makeReadSql({
    source,
    firstRow: firstDataRow,
    lastRow: firstDataRow + rowCount - 1,
  });
  // Both files have exactly one line per data row, in the same order.
  const kinds = cellKindsPath
    ? ` POSITIONAL JOIN read_csv(${quoteSqlLiteral(cellKindsPath)}, header = false, auto_detect = false, columns = {'cell_kinds': 'VARCHAR'})`
    : "";
  return `COPY (SELECT ${selected.join(", ")} FROM ${rows}${kinds}) TO ${quoteSqlLiteral(parquetPath)} (FORMAT parquet, COMPRESSION zstd)`;
}

/** Reads the first rows of the Parquet, with dates as wall clock text. */
function makePreviewSqlFromParquet({
  parquetPath,
  columns,
  maxPreviewRows,
}: {
  parquetPath: string;
  columns: readonly DuckDbColumnSchema[];
  maxPreviewRows: number;
}): string {
  const selected = columns.map(({ column_name, column_type }) => {
    const name = quoteSqlIdentifier(column_name);
    const value =
      column_type === "TIMESTAMP"
        ? `strftime(${name}, ${TIMESTAMP_TEXT})`
        : column_type === "DATE"
          ? `strftime(${name}, '%Y-%m-%d')`
          : name;
    return `${value} AS ${name}`;
  });
  return `SELECT ${selected.join(", ")} FROM read_parquet(${quoteSqlLiteral(parquetPath)}) LIMIT ${maxPreviewRows}`;
}

/**
 * The SQL, and the one helper file, that turn a scanned table into Parquet.
 *
 * Called only by `sniffXlsx`.
 */
export const XlsxSql = {
  /** Reads the header row as text, one column per table column. */
  makeHeaderSqlFromSource,

  /** Lists what each cell holds, for columns that need it. */
  makeCellKindsFileFromTable,

  /** Converts the table to Parquet in one pass, with strict casts. */
  makeCopySqlFromSource,

  /** Reads the first rows of the Parquet, with dates as wall clock text. */
  makePreviewSqlFromParquet,
};
