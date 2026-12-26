import { isNotEmpty, prop } from "@avandar/utils";
import * as XLSX from "xlsx";
import { XlsxRowsToSkip } from "@/utils/xlsx/XlsxRowsToSkip";
import { readXlsxWorksheet } from "../xlsxCalendar/readXlsxWorksheet";
import { emitPreparedXlsx } from "./emitPreparedXlsx";
import { scanPreparedXlsxTable } from "./scanPreparedXlsxTable";
import { XlsxCellEvidence } from "./XlsxCellEvidence";
import type { XlsxSparseRows } from "../xlsxCalendar/readXlsxRows";
import type { PreparedXlsxTable } from "./scanPreparedXlsxTable";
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
    headers.filter(isNotEmpty).map((name) => {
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
    ? XlsxCellEvidence.isXlsxCellPresent(cell)
      ? String(
          XlsxCellEvidence.getNormalizedXlsxCellValueFromCell({
            cell,
            date1904,
            column: { column_type: "VARCHAR" },
          }),
        )
      : ""
    : XLSX.utils.encode_col(columnIndex);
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
  table: PreparedXlsxTable;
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
        column_type: XlsxCellEvidence.getXlsxColumnTypeFromEvidence(
          evidence.get(left + index),
        ),
        null: "YES",
        key: null,
        default: null,
        extra: null,
      };
    },
  );
  return columns;
}

type BuildSavedNamesOptions = {
  rows: SparseRows;
  table: PreparedXlsxTable;
  first: number;
  hasHeader: boolean;
  columns: DuckDbColumnSchema[];
  expected: readonly string[];
};

function _legacyHeaderBase({
  rows,
  table,
  first,
  hasHeader,
  index,
}: Pick<BuildSavedNamesOptions, "rows" | "table" | "first" | "hasHeader"> & {
  index: number;
}): string {
  const cell = rows.get(first)?.get(table.left + index);
  if (!hasHeader) {
    return XLSX.utils.encode_col(table.left + index);
  }
  return cell
    ? XlsxCellEvidence.makeLegacyXlsxHeaderFromCell({
        cell,
        date1904: table.date1904,
      })
    : "__EMPTY";
}

type ClaimLegacyNameOptions = {
  base: string;
  used: Set<string>;
  folded: Set<string>;
  nextSuffix: Map<string, number>;
  expected: ReadonlySet<string>;
  enforceLegacyBudget: boolean;
  budget: (header: string) => string;
};

function _claimLegacyName({
  base,
  used,
  folded,
  nextSuffix,
  expected,
  enforceLegacyBudget,
  budget,
}: ClaimLegacyNameOptions): string | undefined {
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
  return name;
}

function _legacyNames({
  rows,
  table,
  first,
  hasHeader,
  expected,
  enforceLegacyBudget,
}: Pick<BuildSavedNamesOptions, "rows" | "table" | "first" | "hasHeader"> & {
  expected: ReadonlySet<string>;
  enforceLegacyBudget: boolean;
}): string[] | undefined {
  const used = new Set<string>();
  const folded = new Set<string>();
  const nextSuffix = new Map<string, number>();
  const budget = _headerBudget();
  const names: string[] = [];
  for (let index = 0; index < table.width; index++) {
    const name = _claimLegacyName({
      base: _legacyHeaderBase({ rows, table, first, hasHeader, index }),
      used,
      folded,
      nextSuffix,
      expected,
      enforceLegacyBudget,
      budget,
    });
    if (name === undefined) {
      return undefined;
    }
    names.push(name);
  }
  return names;
}

function _buildSavedNames({
  rows,
  table,
  first,
  hasHeader,
  columns,
  expected,
}: BuildSavedNamesOptions): string[] {
  const expectedSet = new Set(expected);
  const modern = columns.map(prop("column_name"));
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

/** Prepares the selected sheet for preview and typed Parquet loading. */
export function prepareXlsx(input: Readonly<XlsxInput>): PreparedXlsx {
  const { rows, firstRow, sheets, defaultSheet, date1904 } = readXlsxWorksheet({
    input: input.bytes,
    sheet: input.sheet,
  });
  const first =
    firstRow +
    XlsxRowsToSkip.makeNormalizedXlsxRowsToSkipFromParseInput(input.rowsToSkip);
  const hasHeader = input.hasHeader ?? true;
  const table = scanPreparedXlsxTable({ rows, first, hasHeader, date1904 });
  if (table.rowCount * table.width > 10_000_000) {
    throw new Error("Worksheet exceeds 10 million output cells");
  }
  const columns = _makeColumns({ rows, first, hasHeader, table });
  if (input.expectedOriginalNames && table.rowCount) {
    const names = _buildSavedNames({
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
  const { previewRows, csvFile } = emitPreparedXlsx({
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
