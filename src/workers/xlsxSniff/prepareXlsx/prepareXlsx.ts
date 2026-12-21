import * as XLSX from "xlsx";
import { restoreXlsxNativeDates } from "../xlsxCalendar/xlsxNativeDates";
import {
  addXlsxColumnEvidence,
  getNormalizedXlsxCellValue,
  getXlsxCellValue,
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
}: {
  cell: XLSX.CellObject | undefined;
  hasHeader: boolean;
  columnIndex: number;
}): string {
  return hasHeader
    ? isXlsxCellPresent(cell)
      ? String(getXlsxCellValue(cell))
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

type ScanTableOptions = {
  date1904: boolean;
  rows: DenseRows;
  range: XLSX.Range | undefined;
  first: number;
  hasHeader: boolean;
};

function _scanTable({
  rows,
  range,
  first,
  hasHeader,
  date1904,
}: ScanTableOptions) {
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
  if (hasHeader && range) {
    scan(first);
  }
  // Stop at the first missing data row, independent of used-range padding.
  while (end <= (range?.e.r ?? -1) && scan(end)) {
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

function _makeCsvWriter() {
  const parts: Array<Uint8Array<ArrayBuffer>> = [];
  const encoder = new TextEncoder();
  const chunkSize = 16 * 1024;
  let chunk = "";
  return {
    append(text: string): void {
      // A chunk holds at most 64 KiB of UTF-8 and preserves surrogate pairs.
      let offset = 0;
      // Offset advances by a variable stride to preserve Unicode boundaries.
      // oxlint-disable-next-line avandar/require-imperative-reason -- stride
      while (offset < text.length) {
        let limit = Math.min(text.length, offset + chunkSize - chunk.length);
        if (
          limit < text.length &&
          /[\uD800-\uDBFF]/u.test(text.charAt(limit - 1))
        ) {
          limit--;
        }
        chunk = `${chunk}${text.slice(offset, limit)}`;
        offset = limit;
        if (chunk.length >= chunkSize - 1) {
          parts.push(encoder.encode(chunk));
          chunk = "";
        }
      }
    },
    finish(): File {
      if (chunk) {
        parts.push(encoder.encode(chunk));
      }
      return new File(parts, "sheet.csv", { type: "text/csv" });
    },
  };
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
  const writer = _makeCsvWriter();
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

function _readWorkbook(bytes: ArrayBuffer) {
  return XLSX.read(bytes, {
    type: "array",
    dense: true,
    cellNF: true,
    bookFiles: true,
    cellDates: false,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
  });
}

/** Prepares the selected sheet for preview and typed Parquet loading. */
export function prepareXlsx(input: Readonly<XlsxInput>): PreparedXlsx {
  const workbook = _readWorkbook(input.bytes);
  const defaultSheet = input.sheet ?? workbook.SheetNames[0] ?? "";
  if (!workbook.SheetNames.includes(defaultSheet)) {
    throw new Error("Worksheet missing");
  }
  const sheet = workbook.Sheets[defaultSheet]!;
  const sheetRef = sheet["!ref"];
  if (!Array.isArray(sheet)) {
    throw new Error("Expected dense worksheet");
  }
  const rows: DenseRows = sheet;
  restoreXlsxNativeDates({ workbook, sheet: defaultSheet, rows });
  Reflect.deleteProperty(workbook, "files");
  const range = sheetRef ? XLSX.utils.decode_range(sheetRef) : undefined;
  const first =
    (range?.s.r ?? 0) + Math.max(0, Math.trunc(input.rowsToSkip ?? 0));
  const hasHeader = input.hasHeader ?? true;
  const date1904 = workbook.Workbook?.WBProps?.date1904 ?? false;
  const table = _scanTable({ rows, range, first, hasHeader, date1904 });
  const columns = _makeColumns({ rows, first, hasHeader, table });
  const { previewRows, csvFile } = _emit({
    rows,
    table: { ...table, columns },
    previewLimit: Math.min(200, input.maxPreviewRows),
  });
  return {
    sheets: workbook.SheetNames,
    defaultSheet,
    columns,
    previewRows,
    rowCount: table.rowCount,
    csvFile,
  };
}
