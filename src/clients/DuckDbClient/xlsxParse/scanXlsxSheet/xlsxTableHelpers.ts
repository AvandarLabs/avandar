import {
  CELL_KIND,
  XlsxCellKind,
} from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";
import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import type {
  TableScan,
  XlsxTable,
  XlsxTableColumn,
} from "./scanXlsxSheet.types";

/** The largest table an import accepts, in rows times columns. */
export const MAX_TABLE_CELLS = 20_000_000;
/** Character code stored for blank cells in a column's `cellKinds` array. */
export const BLANK_KIND_CODE = CELL_KIND.blank.charCodeAt(0);

function _getColumnLetters(columnNumber: number): string {
  const letterIndex = (columnNumber - 1) % 26;
  const prefix = Math.floor((columnNumber - 1) / 26);
  return (
    (prefix > 0 ? _getColumnLetters(prefix) : "") +
    String.fromCharCode(65 + letterIndex)
  );
}

/**
 * Grows a column's cell-kind buffer, filling newly added slots with blanks.
 *
 * Called by `scanXlsxSheet` while accumulating rows and by `_makeTableColumn`
 * when finalizing trailing blank rows.
 */
export function resizeCellKinds({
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
  const type = XlsxCellKind.getXlsxColumnTypeFromEvidence(column);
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
      : resizeCellKinds({ cellKinds: column.cellKinds, length: rowCount });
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

/**
 * Builds the final worksheet table summary from a completed scan.
 *
 * Called only by `scanXlsxSheet` after streaming or unzipping the sheet XML.
 */
export function makeXlsxTableFromScan(
  scan: Readonly<TableScan>,
): XlsxTable | undefined {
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
