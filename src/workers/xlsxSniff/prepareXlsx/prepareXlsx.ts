import * as XLSX from "xlsx";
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

type CellType = "VARCHAR" | "BIGINT" | "DOUBLE" | "BOOLEAN";

function _present(cell: XLSX.CellObject | undefined): cell is XLSX.CellObject {
  return cell !== undefined && cell.t !== "z" && cell.v != null;
}

function _value(cell: XLSX.CellObject): unknown {
  return cell.t === "e" ? (cell.w ?? String(cell.v)) : cell.v;
}

function _type(cell: XLSX.CellObject): CellType {
  const value = _value(cell);
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isSafeInteger(value) ? "BIGINT" : "DOUBLE";
  }
  return typeof value === "boolean" ? "BOOLEAN" : "VARCHAR";
}

function _merge({
  previous,
  nextType,
}: {
  previous: CellType | undefined;
  nextType: CellType;
}): CellType {
  if (!previous || previous === nextType) {
    return nextType;
  }
  if (
    (previous === "BIGINT" || previous === "DOUBLE") &&
    (nextType === "BIGINT" || nextType === "DOUBLE")
  ) {
    return "DOUBLE";
  }
  return "VARCHAR";
}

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
    ? _present(cell)
      ? String(_value(cell))
      : ""
    : XLSX.utils.encode_col(columnIndex);
}

function _scanRow({
  row,
  evidence,
}: {
  row: DenseRows[number];
  evidence: Map<number, CellType> | undefined;
}) {
  let left = Infinity;
  let right = -1;
  row?.forEach((cell, index) => {
    if (!_present(cell)) {
      return;
    }
    left = Math.min(left, index);
    right = Math.max(right, index);
    if (evidence) {
      evidence.set(
        index,
        _merge({ previous: evidence.get(index), nextType: _type(cell) }),
      );
    }
  });
  return right < 0 ? undefined : { left, right };
}

function _scanTable({
  rows,
  range,
  first,
  hasHeader,
}: {
  rows: DenseRows;
  range: XLSX.Range | undefined;
  first: number;
  hasHeader: boolean;
}) {
  const firstData = first + Number(hasHeader);
  let left = Infinity;
  let right = -1;
  let end = firstData;
  const evidence = new Map<number, CellType>();
  function scan(rowIndex: number): boolean {
    const bounds = _scanRow({
      row: rows[rowIndex],
      evidence: rowIndex >= firstData ? evidence : undefined,
    });
    if (!bounds) {
      return false;
    }
    left = Math.min(left, bounds.left);
    right = Math.max(right, bounds.right);
    return true;
  }
  if (range && first <= range.e.r) {
    if (hasHeader) {
      scan(first);
    }
    // Stop at the first missing data row, independent of used-range padding.
    while (end <= range.e.r && scan(end)) {
      end++;
    }
  }
  return {
    left,
    firstData,
    end,
    rowCount: end - firstData,
    width: end > firstData ? right - left + 1 : 0,
    evidence,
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
        column_type: evidence.get(left + index) ?? "VARCHAR",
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
  const { left, firstData, end, columns } = table;
  const previewRows: UnknownRow[] = [];
  const writer = _makeCsvWriter();
  for (let index = firstData; index < end; index++) {
    const values = columns.map((column, columnIndex) => {
      const cell = rows[index]?.[left + columnIndex];
      if (!_present(cell)) {
        return null;
      }
      const value = _value(cell);
      return column.column_type === "VARCHAR" ? String(value) : value;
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
  const range = sheetRef ? XLSX.utils.decode_range(sheetRef) : undefined;
  const first =
    (range?.s.r ?? 0) + Math.max(0, Math.trunc(input.rowsToSkip ?? 0));
  const hasHeader = input.hasHeader ?? true;
  const table = _scanTable({ rows, range, first, hasHeader });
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
