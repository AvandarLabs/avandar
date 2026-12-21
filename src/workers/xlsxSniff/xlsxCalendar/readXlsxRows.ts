import * as XLSX from "xlsx";
import { parseXlsxXml, xlsxAttribute, decodeExcelText } from "./xlsxXml";
import type { SaxesTagNS } from "saxes";

type RawCell = {
  type: string;
  style: number;
  value?: string;
  inline: string;
  inlineRun?: string;
};

function _numericCell({
  value,
  z,
}: {
  value: string;
  z: string;
}): XLSX.CellObject | undefined {
  if (value.trim() === "") {
    return undefined;
  }
  const number = Number(value);
  return Number.isFinite(number)
    ? { t: "n", v: number, z }
    : { t: "s", v: value, z };
}

function _cellValue({
  cell,
  strings,
  styles,
}: {
  cell: RawCell;
  strings: string[];
  styles: string[];
}): XLSX.CellObject | undefined {
  const z = styles[cell.style] ?? "General";
  if (cell.type === "inlineStr") {
    return { t: "s", v: cell.inline, z };
  }
  if (cell.value === undefined) {
    return undefined;
  }
  const value = cell.value;
  switch (cell.type) {
    case "d":
      return { t: "d", v: value, z };
    case "str":
      return { t: "s", v: decodeExcelText(value), z };
    case "e":
      return { t: "e", w: value, z };
    case "s": {
      const index = Number(value);
      if (!/^\d+$/.test(value) || strings[index] === undefined) {
        throw new Error("Invalid shared string reference");
      }
      return { t: "s", v: strings[index], z };
    }
    case "b":
      if (!["0", "1", "true", "false"].includes(value)) {
        throw new Error("Invalid worksheet boolean");
      }
      return { t: "b", v: value === "1" || value === "true", z };
    case "n": {
      return _numericCell({ value, z });
    }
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
  } else if (state.cell && location === "worksheet/sheetData/row/c/v") {
    _startCachedValue(state.cell);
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

/** Reads sparse rows and preserves the actual physical cell addresses. */
export function readXlsxRows({
  bytes,
  strings,
  styles,
}: {
  bytes: Uint8Array;
  strings: string[];
  styles: string[];
}): {
  rows: Array<Array<XLSX.CellObject | undefined> | undefined>;
  firstRow: number;
} {
  const rows: Array<Array<XLSX.CellObject | undefined> | undefined> = [];
  const state: RowState = { row: -1, column: -1 };
  let firstRow = Infinity;
  let count = 0;
  parseXlsxXml(bytes, {
    open: (tag, path) => {
      _openCell({ tag, path, state });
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
          if (++count > 5_000_000) {
            throw new Error("Worksheet exceeds 5 million populated cells");
          }
          const cells = (rows[row] ??= []);
          if (cells[column]) {
            throw new Error("Duplicate worksheet cell address");
          }
          cells[column] = value;
          firstRow = Math.min(firstRow, row);
        }
        state.cell = undefined;
      }
    },
  });
  return { rows, firstRow: Number.isFinite(firstRow) ? firstRow : 0 };
}
