import * as XLSX from "xlsx";
import { normalizeXlsxRowsToSkip } from "@/utils/xlsx/xlsxRowsToSkip";
import { readXlsxWorksheet } from "../xlsxCalendar/readXlsxWorksheet";
import { makeXlsxCsvWriter } from "./makeXlsxCsvWriter";
import {
  addXlsxColumnEvidence,
  getNormalizedXlsxCellValue,
  getXlsxColumnType,
  formatLegacyXlsxHeader,
  isXlsxCellPresent,
} from "./xlsxCellEvidence";
import type { XlsxSparseRows } from "../xlsxCalendar/readXlsxRows";
import type { ColumnEvidence } from "./xlsxCellEvidence";
import type {
  DuckDbColumnSchema,
  UnknownRow,
} from "@/clients/DuckDbClient/DuckDbClient.types";

/** Workbook bytes and table selection. */
export type XlsxInput = {
  bytes: ArrayBuffer;
  sheet?: string;
  hasHeader?: boolean;
  rowsToSkip?: number;
  maxPreviewRows: number;
  expectedOriginalNames?: readonly string[];
};

/** Ordered schema and normalized data for one selected workbook sheet. */
export type PreparedXlsx = {
  sheets: string[];
  defaultSheet: string;
  columns: DuckDbColumnSchema[];
  previewRows: UnknownRow[];
  rowCount: number;
  csvFile: File;
};

// Bound expanded names before case folding, suffixing and SQL escaping.
function _headerBudget() {
  let bytes = 0;
  return (header: string) => {
    bytes += 4 * header.length + 32;
    if (bytes > 1024 * 1024) {
      throw new Error("Workbook expanded schema budget exceeded");
    }
    return header;
  };
}

function _uniqueNames(headers: readonly string[]): string[] {
  const reserved = new Set(
    headers.filter(Boolean).map((name) => {
      return name.toLowerCase();
    }),
  );
  const used = new Set<string>();
  const nextSuffix = new Map<string, number>();
  return headers.map((header, index) => {
    const base = header || `column_${index + 1}`;
    let candidate = base;
    const normalized = base.toLowerCase();
    let suffix = nextSuffix.get(normalized) ?? 2;
    while (
      used.has(candidate.toLowerCase()) ||
      ((!header || candidate !== base) && reserved.has(candidate.toLowerCase()))
    ) {
      candidate = `${base}_${suffix++}`;
    }
    nextSuffix.set(normalized, suffix);
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

type SparseRows = XlsxSparseRows;

function _headerName({
  cell,
  hasHeader,
  columnIndex,
  date1904,
}: {
  cell: XLSX.CellObject | undefined;
  hasHeader: boolean;
  columnIndex: number;
  date1904: boolean;
}): string {
  return hasHeader
    ? isXlsxCellPresent(cell)
      ? String(
          getNormalizedXlsxCellValue({
            cell,
            date1904,
            column: { column_type: "VARCHAR" },
          }),
        )
      : ""
    : XLSX.utils.encode_col(columnIndex);
}

function _scanRow({
  row,
  evidence,
  date1904,
}: {
  date1904: boolean;
  row: ReadonlyMap<number, XLSX.CellObject> | undefined;
  evidence: Map<number, ColumnEvidence> | undefined;
}) {
  let left = Infinity;
  let right = -1;
  row?.forEach((cell, index) => {
    if (!isXlsxCellPresent(cell)) {
      return;
    }
    left = Math.min(left, index);
    right = Math.max(right, index);
    if (evidence) {
      evidence.set(
        index,
        addXlsxColumnEvidence({
          previous: evidence.get(index),
          cell,
          date1904,
        }),
      );
    }
  });
  return right < 0 ? undefined : { left, right };
}

function _scanTable({
  rows,
  first,
  hasHeader,
  date1904,
}: {
  date1904: boolean;
  rows: SparseRows;
  first: number;
  hasHeader: boolean;
}) {
  const firstData = first + Number(hasHeader);
  let left = Infinity;
  let right = -1;
  let end = firstData;
  const evidence = new Map<number, ColumnEvidence>();
  function scan(rowIndex: number): boolean {
    const bounds = _scanRow({
      row: rows.get(rowIndex),
      date1904,
      evidence: rowIndex >= firstData ? evidence : undefined,
    });
    if (!bounds) {
      return false;
    }
    left = Math.min(left, bounds.left);
    right = Math.max(right, bounds.right);
    return true;
  }
  if (hasHeader) {
    scan(first);
  }
  // Stop at the first missing data row, independent of used-range padding.
  while (scan(end)) {
    end++;
  }
  return {
    left,
    firstData,
    end,
    rowCount: end - firstData,
    width: end > firstData ? right - left + 1 : 0,
    evidence,
    date1904,
  };
}

function _makeColumns({
  rows,
  first,
  hasHeader,
  table,
}: {
  rows: SparseRows;
  first: number;
  hasHeader: boolean;
  table: ReturnType<typeof _scanTable>;
}): DuckDbColumnSchema[] {
  const { left, width, evidence } = table;
  const budget = _headerBudget();
  const headers = Array.from({ length: width }, (_, index) => {
    return budget(
      _headerName({
        cell: rows.get(first)?.get(left + index),
        hasHeader,
        columnIndex: left + index,
        date1904: table.date1904,
      }),
    );
  });
  const columns: DuckDbColumnSchema[] = _uniqueNames(headers).map(
    (name, index) => {
      return {
        column_name: name,
        column_type: getXlsxColumnType(evidence.get(left + index)),
        null: "YES",
        key: null,
        default: null,
        extra: null,
      };
    },
  );
  return columns;
}

type ResolveSavedNamesOptions = {
  rows: SparseRows;
  table: ReturnType<typeof _scanTable>;
  first: number;
  hasHeader: boolean;
  columns: DuckDbColumnSchema[];
  expected: readonly string[];
};

function _legacyNames({
  rows,
  table,
  first,
  hasHeader,
  expected,
  enforceLegacyBudget,
}: Pick<ResolveSavedNamesOptions, "rows" | "table" | "first" | "hasHeader"> & {
  expected: ReadonlySet<string>;
  enforceLegacyBudget: boolean;
}): string[] | undefined {
  const used = new Set<string>();
  const folded = new Set<string>();
  const nextSuffix = new Map<string, number>();
  const budget = _headerBudget();
  const names: string[] = [];
  for (let index = 0; index < table.width; index++) {
    const cell = rows.get(first)?.get(table.left + index);
    const base = hasHeader
      ? cell
        ? formatLegacyXlsxHeader({ cell, date1904: table.date1904 })
        : "__EMPTY"
      : XLSX.utils.encode_col(table.left + index);
    let name = base;
    let suffix = nextSuffix.get(base) ?? 1;
    while (used.has(name)) {
      name = `${base}_${suffix++}`;
    }
    if (!expected.has(name)) {
      return undefined;
    }
    // With a modern match, every retained candidate belongs to the already
    // bounded modern name set. Charge a separate budget only for legacy output.
    if (enforceLegacyBudget) {
      budget(base);
    }
    const normalized = name.toLowerCase();
    if (folded.has(normalized)) {
      return undefined;
    }
    nextSuffix.set(base, suffix);
    used.add(name);
    folded.add(normalized);
    names.push(name);
  }
  return names;
}

function _resolveSavedNames({
  rows,
  table,
  first,
  hasHeader,
  columns,
  expected,
}: ResolveSavedNamesOptions): string[] {
  const expectedSet = new Set(expected);
  const modern = columns.map((column) => {
    return column.column_name;
  });
  const sameWidth =
    expectedSet.size === expected.length && expectedSet.size === table.width;
  const modernMatches =
    sameWidth &&
    modern.every((name) => {
      return expectedSet.has(name);
    });
  const legacy = sameWidth
    ? _legacyNames({
        rows,
        table,
        first,
        hasHeader,
        expected: expectedSet,
        enforceLegacyBudget: !modernMatches,
      })
    : undefined;
  if (
    (!modernMatches && !legacy) ||
    (modernMatches &&
      legacy &&
      modern.some((name, index) => {
        return name !== legacy[index];
      }))
  ) {
    throw new Error(
      "Workbook header schema does not match saved column identities",
    );
  }
  return modernMatches ? modern : legacy!;
}

function _emit({
  rows,
  table,
  previewLimit,
}: {
  rows: SparseRows;
  table: ReturnType<typeof _scanTable> & { columns: DuckDbColumnSchema[] };
  previewLimit: number;
}) {
  const { left, firstData, end, columns, date1904 } = table;
  const previewRows: UnknownRow[] = [];
  const writer = makeXlsxCsvWriter();
  for (let index = firstData; index < end; index++) {
    const values = columns.map((column, columnIndex) => {
      const cell = rows.get(index)?.get(left + columnIndex);
      if (!isXlsxCellPresent(cell)) {
        return null;
      }
      return getNormalizedXlsxCellValue({ cell, column, date1904 });
    });
    values.forEach((value, columnIndex) => {
      if (columnIndex) {
        writer.append(",");
      }
      if (value !== null) {
        writer.append(`"${String(value).replaceAll('"', '""')}"`);
      }
    });
    writer.append("\n");
    if (previewRows.length < previewLimit) {
      previewRows.push(
        Object.fromEntries(
          columns.map((column, columnIndex) => {
            return [column.column_name, values[columnIndex]];
          }),
        ),
      );
    }
  }
  return { previewRows, csvFile: writer.finish() };
}

/** Prepares the selected sheet for preview and typed Parquet loading. */
export function prepareXlsx(input: Readonly<XlsxInput>): PreparedXlsx {
  const { rows, firstRow, sheets, defaultSheet, date1904 } = readXlsxWorksheet(
    input.bytes,
    input.sheet,
  );
  const first = firstRow + normalizeXlsxRowsToSkip(input.rowsToSkip);
  const hasHeader = input.hasHeader ?? true;
  const table = _scanTable({ rows, first, hasHeader, date1904 });
  if (table.rowCount * table.width > 10_000_000) {
    throw new Error("Worksheet exceeds 10 million output cells");
  }
  const columns = _makeColumns({ rows, first, hasHeader, table });
  if (input.expectedOriginalNames && table.rowCount) {
    const names = _resolveSavedNames({
      rows,
      table,
      first,
      hasHeader,
      columns,
      expected: input.expectedOriginalNames,
    });
    columns.forEach((column, index) => {
      column.column_name = names[index]!;
    });
  }
  const { previewRows, csvFile } = _emit({
    rows,
    table: { ...table, columns },
    previewLimit: Math.min(200, input.maxPreviewRows),
  });
  return {
    sheets,
    defaultSheet,
    columns,
    previewRows,
    rowCount: table.rowCount,
    csvFile,
  };
}
