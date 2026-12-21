import * as XLSX from "xlsx";
import { parseXlsxXml, xlsxAttribute, decodeExcelText } from "./xlsxXml";
import type { XlsxFormatClassifier } from "./xlsxCalendar";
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

type RawCell = {
  type: string;
  style: number;
  value?: string;
  inline: string;
  hasInline?: boolean;
  inlineRun?: string;
};

function _numericCell({
  value,
  format,
}: {
  value: string;
  format: Pick<XlsxCell, "z" | "legacyFormat" | "classifyFormat">;
}): XlsxCell | undefined {
  if (value.trim() === "") {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number)
    ? { t: "n", v: number, ...format }
    : { t: "s", v: value, z: format.z };
}

function _sharedString({
  value,
  strings,
}: {
  value: string;
  strings: string[];
}): string {
  const index = Number(value);
  if (!/^\d+$/.test(value) || strings[index] === undefined) {
    throw new Error("Invalid shared string reference");
  }
  return strings[index];
}

function _cellValue({
  cell,
  strings,
  styles,
}: {
  cell: RawCell;
  strings: string[];
  styles: XlsxCellStyle[];
}): XlsxCell | undefined {
  const style = styles[cell.style];
  const z = style?.format ?? "General";
  const format = {
    z,
    legacyFormat: style?.legacyFormat ?? 0,
    classifyFormat: style?.classifyFormat,
  };
  if (cell.type === "inlineStr") {
    return cell.hasInline ? { t: "s", v: cell.inline, z } : undefined;
  }
  if (cell.value === undefined) {
    return undefined;
  }
  const value = cell.value;
  switch (cell.type) {
    case "d":
      return { t: "d", v: value, ...format };
    case "str":
      return { t: "s", v: decodeExcelText(value), z };
    case "e":
      return { t: "e", w: value, z };
    case "s":
      return { t: "s", v: _sharedString({ value, strings }), z };
    case "b":
      if (!["0", "1", "true", "false"].includes(value)) {
        throw new Error("Invalid worksheet boolean");
      }
      return { t: "b", v: value === "1" || value === "true", z };
    case "n":
      return _numericCell({ value, format });
    default:
      throw new Error("Unsupported worksheet cell type");
  }
}

type RowState = {
  row: number;
  column: number;
  cell?: RawCell;
  implicitRow?: boolean;
};
function _startRow({ tag, state }: { tag: SaxesTagNS; state: RowState }): void {
  const address = xlsxAttribute(tag, "r");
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

function _startCachedValue(cell: RawCell): void {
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
  const address = xlsxAttribute(tag, "r");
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
    type: xlsxAttribute(tag, "t") ?? "n",
    style: Number(xlsxAttribute(tag, "s") ?? 0),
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
  cell: RawCell | undefined;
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
  cell: RawCell | undefined;
  path: string[];
}): void {
  if (
    cell &&
    [
      "worksheet/sheetData/row/c/is/t",
      "worksheet/sheetData/row/c/is/r/t",
    ].includes(path.join("/"))
  ) {
    cell.inline += decodeExcelText(cell.inlineRun ?? "");
    cell.inlineRun = undefined;
  }
}

/** Sparse cells indexed by their physical worksheet row and column. */
export type XlsxSparseRows = ReadonlyMap<
  number,
  ReadonlyMap<number, XLSX.CellObject>
>;

function _dimensionStart(tag: SaxesTagNS): number {
  const first = xlsxAttribute(tag, "ref")?.split(":")[0];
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
  budget: { count: number; estimatedBytes: number };
};

function _storeCell({
  rows,
  row,
  column,
  value,
  rawType,
  budget,
}: StoreCellOptions): void {
  if (++budget.count > 5_000_000) {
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

/** Reads sparse rows and preserves the actual physical cell addresses. */
export function readXlsxRows({
  bytes,
  strings,
  styles,
}: {
  bytes: Uint8Array;
  strings: string[];
  styles: XlsxCellStyle[];
}): {
  rows: XlsxSparseRows;
  firstRow: number;
} {
  const rows = new Map<number, Map<number, XLSX.CellObject>>();
  const state: RowState = { row: -1, column: -1 };
  let firstRow = Infinity;
  const budget = { count: 0, estimatedBytes: 0 };
  parseXlsxXml(bytes, {
    open: (tag, path) => {
      if (path.join("/") === "worksheet/dimension") {
        firstRow = Math.min(firstRow, _dimensionStart(tag));
      }
      _openCell({ tag, path, state });
      if (state.cell && path.join("/") === "worksheet/sheetData/row/c") {
        firstRow = Math.min(firstRow, state.row);
      }
    },
    text: (value, path) => {
      _appendCellText({ value, path, cell: state.cell });
    },
    close: (path) => {
      const { cell, row, column } = state;
      _finishInlineRun({ cell, path });
      if (cell && path.join("/") === "worksheet/sheetData/row/c") {
        const value = _cellValue({ cell, strings, styles });
        if (value) {
          _storeCell({ rows, row, column, value, rawType: cell.type, budget });
          firstRow = Math.min(firstRow, row);
        }
        state.cell = undefined;
      }
    },
  });
  return { rows, firstRow: Number.isFinite(firstRow) ? firstRow : 0 };
}
