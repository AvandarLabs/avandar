import {
  CELL_KIND,
  getXlsxCellKindFromCell,
  getXlsxColumnTypeFromEvidence,
} from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import { XlsxSheetBytes } from "@/clients/DuckDbClient/xlsxParse/XlsxSheetBytes";
import type {
  ScanOptions,
  TableScan,
  XlsxTable,
  XlsxTableColumn,
} from "./scanXlsxSheet.types";
import type { XlsxCellKind } from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";

export type { XlsxTable, XlsxTableColumn } from "./scanXlsxSheet.types";

/** The largest table an import accepts, in rows times columns. */
const MAX_TABLE_CELLS = 20_000_000;
/** How long the scan runs before it lets the page respond. */
const MAX_BLOCKING_MS = 10;
/** Excel OOXML worksheet limits. */
const MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;
const BLANK_KIND_CODE = CELL_KIND.blank.charCodeAt(0);

/**
 * The next dimension, row start, cell, or end of the sheet data, whatever
 * the prefix. Groups: dimension attributes, row attributes, cell attributes,
 * cell content.
 */
const NEXT_TAG =
  /<(?:\w+:)?(?:dimension(\s[^>]*?)?\/?>|row(\s[^>]*?)?\/?>|c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)|sheetData(?:\s[^>]*)?\/>)|<\/(?:\w+:)?sheetData>/g;
const DIMENSION_START = /^<(?:\w+:)?dimension/;
const ROW_START = /^<(?:\w+:)?row/;
const CELL_START = /^<(?:\w+:)?c/;
const OPEN_CELL = /<(?:\w+:)?c[\s>]/;
const DIMENSION_REFERENCE = /\sref=["']([A-Z]+)\d+(?::([A-Z]+)\d+)?["']/;
const REFERENCE_ATTRIBUTE = /\sr=["']([^"']*)["']/;
const ROW_DIGITS = /^\d+$/;
const CELL_REFERENCE = /^([A-Z]+)(\d+)$/;
const CELL_TYPE = /\st=["'](\w+)["']/;
const CELL_STYLE = /\ss=["'](\d+)["']/;
const CELL_VALUE =
  /<(?:\w+:)?v(?:\s(?:[^>"'/]|"[^"]*"|'[^']*')*)?>([^<]+)<\/(?:\w+:)?v>/;
const INLINE_TEXT = /<(?:\w+:)?is[\s>/]/;

function _assertBound({ value, max }: { value: number; max: number }): void {
  if (!Number.isInteger(value) || value < 1 || value > max) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
}

function _getColumnNumber(letters: string): number {
  return Array.from(letters).reduce((total, letter) => {
    return total * 26 + letter.charCodeAt(0) - 64;
  }, 0);
}

function _getColumnLetters(columnNumber: number): string {
  const letterIndex = (columnNumber - 1) % 26;
  const prefix = Math.floor((columnNumber - 1) / 26);
  return (
    (prefix > 0 ? _getColumnLetters(prefix) : "") +
    String.fromCharCode(65 + letterIndex)
  );
}

function _resizeCellKinds({
  cellKinds,
  length,
}: {
  cellKinds: Uint8Array;
  length: number;
}): Uint8Array {
  const resized = new Uint8Array(length);
  resized.set(cellKinds);
  resized.fill(BLANK_KIND_CODE, cellKinds.length);
  return resized;
}

function _makeTableScan({
  workbook,
  hasHeader,
  rowsToSkip,
  expectedColumnCount,
}: Readonly<ScanOptions>): TableScan {
  return {
    workbook,
    hasHeader,
    rowsToSkip,
    expectedColumnCount,
    unread: "",
    isDone: false,
    row: 0,
    column: 0,
    tableRow: undefined,
    firstDataRow: 0,
    lastDataRow: 0,
    firstColumn: Infinity,
    lastColumn: 0,
    dimensionColumns: undefined,
    columns: new Map(),
    headerKinds: new Map(),
    misreadColumns: new Set(),
  };
}

/** Records a data cell in its column. */
function _addDataCell({
  scan,
  kind,
  value,
}: {
  scan: TableScan;
  kind: XlsxCellKind;
  value: string | undefined;
}): void {
  const rowIndex = scan.row - scan.firstDataRow;
  const width = scan.lastColumn - scan.firstColumn + 1;
  if ((rowIndex + 1) * width > MAX_TABLE_CELLS) {
    throw new XlsxImportError({ code: "table-too-large" });
  }
  scan.lastDataRow = scan.row;
  const column = scan.columns.get(scan.column) ?? {
    kinds: new Set(),
    hasFraction: false,
    hasUnsafeInteger: false,
    cellKinds: new Uint8Array(1024).fill(BLANK_KIND_CODE),
  };
  scan.columns.set(scan.column, column);
  column.kinds.add(kind);
  if (kind === CELL_KIND.number || kind === CELL_KIND.measure) {
    const number = Number(value);
    column.hasFraction ||= !Number.isInteger(number);
    column.hasUnsafeInteger ||= !Number.isSafeInteger(number);
  }
  if (rowIndex >= column.cellKinds.length) {
    column.cellKinds = _resizeCellKinds({
      cellKinds: column.cellKinds,
      length: Math.max(rowIndex + 1, 2 * rowIndex),
    });
  }
  column.cellKinds[rowIndex] = kind.charCodeAt(0);
}

/** Records a cell that has a value, or ends the table after a blank row. */
function _addCell({
  scan,
  kind,
  value,
}: {
  scan: TableScan;
  kind: XlsxCellKind;
  value: string | undefined;
}): void {
  if (scan.row > scan.lastDataRow + 1) {
    scan.isDone = true;
    return;
  }
  scan.firstColumn = Math.min(scan.firstColumn, scan.column);
  scan.lastColumn = Math.max(scan.lastColumn, scan.column);
  if (scan.row < scan.firstDataRow) {
    scan.headerKinds.set(scan.column, kind);
  } else {
    _addDataCell({ scan, kind, value });
  }
}

function _readCellColumn({
  scan,
  attributes,
}: {
  scan: TableScan;
  attributes: string;
}): number {
  const rawReference = REFERENCE_ATTRIBUTE.exec(attributes)?.[1];
  if (rawReference === undefined) {
    return scan.column + 1;
  }
  const match = CELL_REFERENCE.exec(rawReference);
  if (!match || Number(match[2]) !== scan.row) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  return _getColumnNumber(match[1]!);
}

function _readCell({
  scan,
  attributes,
  content,
}: {
  scan: TableScan;
  attributes: string;
  content: string;
}): void {
  _assertBound({ value: scan.row, max: MAX_ROWS });
  const column = _readCellColumn({ scan, attributes });
  _assertBound({ value: column, max: MAX_COLUMNS });
  if (column <= scan.column) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  scan.column = column;
  if (scan.tableRow === undefined) {
    scan.tableRow = scan.row + scan.rowsToSkip;
    scan.firstDataRow = scan.tableRow + Number(scan.hasHeader);
    scan.lastDataRow = scan.firstDataRow - 1;
  }
  if (scan.row < scan.tableRow) {
    return;
  }
  const type = CELL_TYPE.exec(attributes)?.[1] ?? "n";
  const value = content ? CELL_VALUE.exec(content)?.[1] : undefined;
  if (type === "s" && (value === undefined || value.trim() === "")) {
    if (scan.row >= scan.firstDataRow) {
      scan.misreadColumns.add(scan.column);
    }
    return;
  }
  if (!content) {
    return;
  }
  const { isDate1904, styleKinds } = scan.workbook;
  const styleIndex = Number(CELL_STYLE.exec(attributes)?.[1] ?? 0);
  const kind = getXlsxCellKindFromCell({
    type,
    value,
    isInline: value === undefined && INLINE_TEXT.test(content),
    format: styleKinds[styleIndex] ?? "general",
    isDate1904,
  });
  if (kind !== CELL_KIND.blank) {
    _addCell({ scan, kind, value });
  }
}

function _readRow({
  scan,
  attributes,
}: {
  scan: TableScan;
  attributes: string;
}): void {
  const rawRow = REFERENCE_ATTRIBUTE.exec(attributes)?.[1];
  if (rawRow !== undefined && !ROW_DIGITS.test(rawRow)) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  const row = rawRow === undefined ? scan.row + 1 : Number(rawRow);
  _assertBound({ value: row, max: MAX_ROWS });
  if (row <= scan.row) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  scan.row = row;
  scan.column = 0;
  if (scan.tableRow !== undefined && scan.row > scan.lastDataRow + 1) {
    scan.isDone = true;
  }
}

function _readDimension(
  attributes: string,
): { first: number; last: number } | undefined {
  const match = DIMENSION_REFERENCE.exec(attributes);
  if (!match) {
    return undefined;
  }
  const first = _getColumnNumber(match[1]!);
  const last = _getColumnNumber(match[2] ?? match[1]!);
  if (first < 1 || last > MAX_COLUMNS || first > last) {
    return undefined;
  }
  return { first, last };
}

/** Reads one more piece of the worksheet's XML. */
function _readPiece({ scan, xml }: { scan: TableScan; xml: string }): void {
  const text = scan.unread + xml;
  let position = 0;
  NEXT_TAG.lastIndex = 0;
  for (
    let tag = NEXT_TAG.exec(text);
    tag && !scan.isDone;
    tag = NEXT_TAG.exec(text)
  ) {
    position = NEXT_TAG.lastIndex;
    const [
      matched,
      dimensionAttributes = "",
      rowAttributes = "",
      attributes = "",
      content = "",
    ] = tag;
    if (DIMENSION_START.test(matched)) {
      scan.dimensionColumns ??= _readDimension(dimensionAttributes);
    } else if (ROW_START.test(matched)) {
      _readRow({ scan, attributes: rowAttributes });
    } else if (CELL_START.test(matched)) {
      _readCell({ scan, attributes, content });
    } else {
      scan.isDone = true;
    }
  }
  const tail = text.slice(position);
  const openCell = OPEN_CELL.exec(tail);
  const keepFrom = openCell ? openCell.index : tail.lastIndexOf("<");
  scan.unread = keepFrom === -1 ? "" : tail.slice(keepFrom);
}

function _makeTableColumn({
  scan,
  columnNumber,
  rowCount,
}: {
  scan: Readonly<TableScan>;
  columnNumber: number;
  rowCount: number;
}): XlsxTableColumn {
  const letters = _getColumnLetters(columnNumber);
  const headerKind = scan.headerKinds.get(columnNumber) ?? CELL_KIND.blank;
  const isMisread = scan.misreadColumns.has(columnNumber);
  const column = scan.columns.get(columnNumber);
  if (!column) {
    return {
      letters,
      type: "VARCHAR",
      headerKind,
      cellKinds: isMisread
        ? new Uint8Array(rowCount).fill(BLANK_KIND_CODE)
        : undefined,
    };
  }
  const type = getXlsxColumnTypeFromEvidence(column);
  const isRewritten =
    isMisread ||
    (type === "VARCHAR" &&
      Array.from(column.kinds).some((kind) => {
        return kind !== CELL_KIND.text;
      }));
  if (!isRewritten) {
    return { letters, type, headerKind, cellKinds: undefined };
  }
  const cellKinds =
    column.cellKinds.length >= rowCount
      ? column.cellKinds.subarray(0, rowCount)
      : _resizeCellKinds({ cellKinds: column.cellKinds, length: rowCount });
  return { letters, type, headerKind, cellKinds };
}

function _getTableColumnBounds({
  scan,
  rowCount,
}: {
  scan: Readonly<TableScan>;
  rowCount: number;
}): { firstColumn: number; lastColumn: number } {
  const { expectedColumnCount, dimensionColumns, firstColumn, lastColumn } =
    scan;
  if (
    expectedColumnCount === undefined ||
    lastColumn - firstColumn + 1 === expectedColumnCount ||
    dimensionColumns === undefined
  ) {
    return { firstColumn, lastColumn };
  }
  const expandedFirst = Math.min(firstColumn, dimensionColumns.first);
  const expandedLast = Math.max(lastColumn, dimensionColumns.last);
  if (expandedLast - expandedFirst + 1 !== expectedColumnCount) {
    return { firstColumn, lastColumn };
  }
  if (rowCount * expectedColumnCount > MAX_TABLE_CELLS) {
    throw new XlsxImportError({ code: "table-too-large" });
  }
  return { firstColumn: expandedFirst, lastColumn: expandedLast };
}

function _makeTable(scan: Readonly<TableScan>): XlsxTable | undefined {
  if (scan.columns.size === 0) {
    return undefined;
  }
  const rowCount = scan.lastDataRow - scan.firstDataRow + 1;
  const { firstColumn, lastColumn } = _getTableColumnBounds({
    scan,
    rowCount,
  });
  return {
    headerRow: scan.hasHeader ? scan.tableRow : undefined,
    firstDataRow: scan.firstDataRow,
    rowCount,
    columns: Array.from(
      { length: lastColumn - firstColumn + 1 },
      (_, index) => {
        return _makeTableColumn({
          scan,
          columnNumber: firstColumn + index,
          rowCount,
        });
      },
    ),
  };
}

/** Lets the page handle input and paint. Timers would wait in hidden tabs. */
function _yieldToPage(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(undefined);
  });
}

async function _readSheet({
  options,
  pieces,
}: {
  options: Readonly<ScanOptions>;
  pieces: Iterable<Uint8Array>;
}): Promise<XlsxTable | undefined> {
  const scan = _makeTableScan(options);
  const decoder = new TextDecoder();
  let sliceStart = performance.now();
  for (const piece of pieces) {
    _readPiece({ scan, xml: decoder.decode(piece, { stream: true }) });
    if (scan.isDone) {
      break;
    }
    if (performance.now() - sliceStart > MAX_BLOCKING_MS) {
      await _yieldToPage();
      options.signal?.throwIfAborted();
      sliceStart = performance.now();
    }
  }
  if (!scan.isDone) {
    throw new XlsxImportError({ code: "not-a-workbook" });
  }
  return _makeTable(scan);
}

/**
 * Finds the table in one worksheet, and the type each of its columns needs.
 *
 * The table starts `rowsToSkip` rows below the first row that has cells, and
 * ends at the first row without a value. Its columns span every header and
 * data cell with a value.
 *
 * DuckDB types a column from its first data row and does not report what the
 * other cells hold, so this reads every cell's type and number format, and
 * leaves its value to DuckDB. Runs on the main thread in short slices. Called
 * only by `sniffXlsx`.
 *
 * @returns The table, or `undefined` when the sheet has no data rows.
 * @throws XlsxImportError `table-too-large` or `not-a-workbook`.
 */
export async function scanXlsxSheet(
  options: Readonly<ScanOptions>,
): Promise<XlsxTable | undefined> {
  options.signal?.throwIfAborted();
  try {
    return await _readSheet({
      options,
      pieces: XlsxSheetBytes.stream(options),
    });
  } catch (error) {
    options.signal?.throwIfAborted();
    if (error instanceof XlsxImportError && error.code === "table-too-large") {
      throw error;
    }
  }
  // Streaming can stop early in a valid file. See `XlsxSheetBytes.stream`.
  try {
    return await _readSheet({
      options,
      pieces: XlsxSheetBytes.unzip(options),
    });
  } catch (cause) {
    options.signal?.throwIfAborted();
    throw cause instanceof XlsxImportError
      ? cause
      : new XlsxImportError({ code: "not-a-workbook", cause });
  }
}
