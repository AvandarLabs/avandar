import * as XLSX from "xlsx";
import { getXlsxCellFromRawCell } from "./getXlsxCellFromRawCell";
import { XlsxXml } from "./XlsxXml";
import type { XlsxRawCell } from "./getXlsxCellFromRawCell";
import type { XlsxFormatClassifier } from "./XlsxCalendar/XlsxCalendar";
import type { SaxesTagNS } from "saxes";

/** Inference and original display format for worksheet cells. */
export type XlsxCellStyle = {
  format: string;
  legacyFormat: string | number;
  classifyFormat: XlsxFormatClassifier;
};

/** Cell evidence including the original workbook number format. */
export type XlsxCell = XLSX.CellObject & {
  legacyFormat?: string | number;
  classifyFormat?: XlsxFormatClassifier;
};

type RowState = {
  row: number;
  column: number;
  cell?: XlsxRawCell;
  implicitRow?: boolean;
};
function _startRow({ tag, state }: { tag: SaxesTagNS; state: RowState }): void {
  const address = XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "r" });
  const nextRow = Number(address ?? state.row + 2) - 1;
  if (nextRow <= state.row) {
    throw new Error("Worksheet rows out of order");
  }
  state.row = nextRow;
  state.implicitRow = address === undefined;
  state.column = -1;
  if (!Number.isInteger(state.row) || state.row < 0 || state.row >= 1048576) {
    throw new Error("Invalid worksheet row address");
  }
}

function _startCachedValue(cell: XlsxRawCell): void {
  if (cell.value !== undefined) {
    throw new Error("Duplicate worksheet cache value");
  }
  cell.value = "";
}
function _startCell({
  tag,
  state,
}: {
  tag: SaxesTagNS;
  state: RowState;
}): void {
  const address = XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "r" });
  const decoded =
    address && /^[A-Z]{1,3}[1-9]\d*$/.test(address)
      ? XLSX.utils.decode_cell(address)
      : undefined;
  if (
    state.implicitRow &&
    state.column === -1 &&
    decoded &&
    decoded.r >= state.row
  ) {
    state.row = decoded.r;
  }
  state.column = decoded?.c ?? state.column + 1;
  if (
    (address && (!decoded || decoded.r !== state.row)) ||
    state.column < 0 ||
    state.column >= 16384 ||
    state.row >= 1048576
  ) {
    throw new Error("Invalid worksheet cell address");
  }
  state.cell = {
    type: XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "t" }) ?? "n",
    style: Number(
      XlsxXml.getXlsxAttributeFromTag({ tag: tag, name: "s" }) ?? 0,
    ),
    inline: "",
  };
}

function _openCell({
  tag,
  path,
  state,
}: {
  tag: SaxesTagNS;
  path: string[];
  state: RowState;
}): void {
  const location = path.join("/");
  if (location === "worksheet/sheetData/row") {
    _startRow({ tag, state });
  } else if (location === "worksheet/sheetData/row/c") {
    _startCell({ tag, state });
  } else if (state.cell) {
    if (location === "worksheet/sheetData/row/c/is") {
      state.cell.hasInline = true;
    }
    if (location === "worksheet/sheetData/row/c/v") {
      _startCachedValue(state.cell);
    }
  }
}

function _appendCellText({
  value,
  path,
  cell,
}: {
  value: string;
  path: string[];
  cell: XlsxRawCell | undefined;
}): void {
  if (!cell) {
    return;
  }
  const location = path.join("/");
  if (location === "worksheet/sheetData/row/c/v") {
    cell.value = (cell.value ?? "") + value;
  } else if (
    [
      "worksheet/sheetData/row/c/is/t",
      "worksheet/sheetData/row/c/is/r/t",
    ].includes(location)
  ) {
    cell.inlineRun = (cell.inlineRun ?? "") + value;
  }
  if (
    (cell.value?.length ?? 0) +
      cell.inline.length +
      (cell.inlineRun?.length ?? 0) >
    131072
  ) {
    throw new Error("Worksheet cell text too large");
  }
}

function _finishInlineRun({
  cell,
  path,
}: {
  cell: XlsxRawCell | undefined;
  path: string[];
}): void {
  if (
    cell &&
    [
      "worksheet/sheetData/row/c/is/t",
      "worksheet/sheetData/row/c/is/r/t",
    ].includes(path.join("/"))
  ) {
    cell.inline += XlsxXml.makeDecodedExcelTextFromEscapedText(
      cell.inlineRun ?? "",
    );
    cell.inlineRun = undefined;
  }
}

/** Sparse cells indexed by their physical worksheet row and column. */
export type XlsxSparseRows = Map<number, Map<number, XLSX.CellObject>>;

function _dimensionStart(tag: SaxesTagNS): number {
  const first = XlsxXml.getXlsxAttributeFromTag({
    tag: tag,
    name: "ref",
  })?.split(":")[0];
  if (!first || !/^[A-Z]{1,3}[1-9]\d*$/.test(first)) {
    return Infinity;
  }
  const { r, c } = XLSX.utils.decode_cell(first);
  return r < 1048576 && c < 16384 ? r : Infinity;
}

type StoreCellOptions = {
  rows: Map<number, Map<number, XLSX.CellObject>>;
  row: number;
  column: number;
  value: XLSX.CellObject;
  rawType: string;
  budget: { populatedCellCount: number; estimatedBytes: number };
};

function _storeCell({
  rows,
  row,
  column,
  value,
  rawType,
  budget,
}: StoreCellOptions): void {
  if (++budget.populatedCellCount > 5_000_000) {
    throw new Error("Worksheet exceeds 5 million populated cells");
  }
  const prior = rows.get(row);
  budget.estimatedBytes +=
    128 +
    (prior ? 0 : 192) +
    (typeof value.v === "string" && rawType !== "s" ? 2 * value.v.length : 0);
  if (budget.estimatedBytes > 256 * 1024 * 1024) {
    throw new Error("Worksheet sparse cell memory budget exceeded");
  }
  const cells = prior ?? new Map<number, XLSX.CellObject>();
  if (cells.has(column)) {
    throw new Error("Duplicate worksheet cell address");
  }
  cells.set(column, value);
  if (!prior) {
    rows.set(row, cells);
  }
}

type RowRead = {
  rows: Map<number, Map<number, XLSX.CellObject>>;
  state: RowState;
  firstRow: number;
  budget: { populatedCellCount: number; estimatedBytes: number };
};

function _closeRowCell({
  read,
  path,
  strings,
  styles,
}: {
  read: RowRead;
  path: string[];
  strings: readonly string[];
  styles: readonly XlsxCellStyle[];
}): void {
  const { cell, row, column } = read.state;
  _finishInlineRun({ cell, path });
  if (cell && path.join("/") === "worksheet/sheetData/row/c") {
    const value = getXlsxCellFromRawCell({ cell, strings, styles });
    if (value) {
      _storeCell({
        rows: read.rows,
        row,
        column,
        value,
        rawType: cell.type,
        budget: read.budget,
      });
      read.firstRow = Math.min(read.firstRow, row);
    }
    read.state.cell = undefined;
  }
}

function _makeRowVisitor({
  read,
  strings,
  styles,
}: {
  read: RowRead;
  strings: readonly string[];
  styles: readonly XlsxCellStyle[];
}) {
  return {
    open: (tag: SaxesTagNS, path: string[]) => {
      if (path.join("/") === "worksheet/dimension") {
        read.firstRow = Math.min(read.firstRow, _dimensionStart(tag));
      }
      _openCell({ tag, path, state: read.state });
      if (read.state.cell && path.join("/") === "worksheet/sheetData/row/c") {
        read.firstRow = Math.min(read.firstRow, read.state.row);
      }
    },
    text: (value: string, path: string[]) => {
      _appendCellText({ value, path, cell: read.state.cell });
    },
    close: (path: string[]) => {
      _closeRowCell({ read, path, strings, styles });
    },
  };
}

/** Reads sparse rows and preserves the actual physical cell addresses. */
export function readXlsxRows({
  bytes,
  strings,
  styles,
}: {
  bytes: Uint8Array;
  strings: readonly string[];
  styles: readonly XlsxCellStyle[];
}): {
  rows: XlsxSparseRows;
  firstRow: number;
} {
  const read: RowRead = {
    rows: new Map<number, Map<number, XLSX.CellObject>>(),
    state: { row: -1, column: -1 },
    firstRow: Infinity,
    budget: { populatedCellCount: 0, estimatedBytes: 0 },
  };
  XlsxXml.parseXlsxXml({
    bytes,
    visitor: _makeRowVisitor({ read, strings, styles }),
  });
  return {
    rows: read.rows,
    firstRow: Number.isFinite(read.firstRow) ? read.firstRow : 0,
  };
}
