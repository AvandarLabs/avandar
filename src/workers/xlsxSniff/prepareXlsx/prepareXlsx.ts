import * as XLSX from "xlsx";
import { normalizeXlsxRowsToSkip } from "@/utils/xlsx/xlsxRowsToSkip";
import { readXlsxWorksheet } from "../xlsxCalendar/readXlsxWorksheet";
import { makeXlsxCsvWriter } from "./makeXlsxCsvWriter";
import {
  addXlsxColumnEvidence,
  getNormalizedXlsxCellValue,
  getXlsxColumnType,
  isXlsxCellPresent,
} from "./xlsxCellEvidence";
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

function _uniqueNames(headers: readonly string[]): string[] {
  const reserved = new Set(
    headers.filter(Boolean).map((name) => {
      return name.toLowerCase();
    }),
  );
  const used = new Set<string>();
  return headers.map((header, index) => {
    const base = header || `column_${index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (
      used.has(candidate.toLowerCase()) ||
      ((!header || candidate !== base) && reserved.has(candidate.toLowerCase()))
    ) {
      candidate = `${base}_${suffix++}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

type DenseRows = ReadonlyArray<
  ReadonlyArray<XLSX.CellObject | undefined> | undefined
>;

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
  row: DenseRows[number];
  evidence: Map<number, ColumnEvidence> | undefined;
}) {
  let left = Infinity;
  let right = -1;
  Object.keys(row ?? []).forEach((key) => {
    const index = Number(key);
    const cell = row?.[index];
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
  rows: DenseRows;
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
      row: rows[rowIndex],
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
  // oxlint-disable-next-line avandar/require-imperative-reason -- first blank
  while (end < rows.length && scan(end)) {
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
  rows: DenseRows;
  first: number;
  hasHeader: boolean;
  table: ReturnType<typeof _scanTable>;
}): DuckDbColumnSchema[] {
  const { left, width, evidence } = table;
  const headers = Array.from({ length: width }, (_, index) => {
    return _headerName({
      cell: rows[first]?.[left + index],
      hasHeader,
      columnIndex: left + index,
      date1904: table.date1904,
    });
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
  rows: DenseRows;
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
}: Pick<
  ResolveSavedNamesOptions,
  "rows" | "table" | "first" | "hasHeader"
>): string[] {
  const used = new Set<string>();
  return Array.from({ length: table.width }, (_, index) => {
    const cell = rows[first]?.[table.left + index];
    const base = hasHeader
      ? cell
        ? XLSX.utils.format_cell({ ...cell })
        : "__EMPTY"
      : XLSX.utils.encode_col(table.left + index);
    let name = base;
    let suffix = 1;
    while (used.has(name)) {
      name = `${base}_${suffix++}`;
    }
    used.add(name);
    return name;
  });
}

function _resolveSavedNames({
  rows,
  table,
  first,
  hasHeader,
  columns,
  expected,
}: ResolveSavedNamesOptions): string[] {
  const modern = columns.map((column) => {
    return column.column_name;
  });
  const legacy = _legacyNames({ rows, table, first, hasHeader });
  const matches = (names: string[]) => {
    return (
      names.length === expected.length &&
      new Set(
        names.map((name) => {
          return name.toLowerCase();
        }),
      ).size === names.length &&
      expected.every((name) => {
        return names.includes(name);
      })
    );
  };
  const modernMatches = matches(modern);
  const legacyMatches = matches(legacy);
  if (
    new Set(expected).size !== expected.length ||
    (!modernMatches && !legacyMatches) ||
    (modernMatches &&
      legacyMatches &&
      modern.some((name, index) => {
        return name !== legacy[index];
      }))
  ) {
    throw new Error("Workbook columns do not match saved column identities");
  }
  return modernMatches ? modern : legacy;
}

function _emit({
  rows,
  table,
  previewLimit,
}: {
  rows: DenseRows;
  table: ReturnType<typeof _scanTable> & { columns: DuckDbColumnSchema[] };
  previewLimit: number;
}) {
  const { left, firstData, end, columns, date1904 } = table;
  const previewRows: UnknownRow[] = [];
  const writer = makeXlsxCsvWriter();
  for (let index = firstData; index < end; index++) {
    const values = columns.map((column, columnIndex) => {
      const cell = rows[index]?.[left + columnIndex];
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
