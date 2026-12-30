import type { XlsxPackage } from "@/clients/DuckDbClient/xlsxParse/readXlsxPackage/readXlsxPackage";
import type {
  XlsxCellKind,
  XlsxColumnType,
} from "@/clients/DuckDbClient/xlsxParse/XlsxCellKind";

/** One output column of a worksheet table, from left to right. */
export type XlsxTableColumn = {
  /** The column's letters in the worksheet. */
  letters: string;
  type: XlsxColumnType;
  /** What the column's header cell holds. */
  headerKind: XlsxCellKind;
  /**
   * What each data row holds, as `CELL_KIND` character codes. Set for mixed
   * text columns and any column with blank cells DuckDB misreads.
   */
  cellKinds: Uint8Array | undefined;
};

/** Where a worksheet's table is, and what each of its columns holds. */
export type XlsxTable = {
  headerRow: number | undefined;
  firstDataRow: number;
  rowCount: number;
  columns: XlsxTableColumn[];
};

/** Inputs to `scanXlsxSheet`, describing the workbook bytes and table start. */
export type ScanOptions = {
  bytes: Uint8Array;
  sheetPath: string;
  workbook: Pick<XlsxPackage, "isDate1904" | "styleKinds">;
  hasHeader: boolean;
  rowsToSkip: number;
  /**
   * Column count of a saved dataset on resync or resume, allowing expansion
   * to `<dimension>` when it matches exactly.
   */
  expectedColumnCount?: number;
  signal?: AbortSignal;
};

/** Mutable evidence accumulated for one worksheet column during a scan. */
export type ColumnScan = {
  kinds: Set<XlsxCellKind>;
  hasFraction: boolean;
  hasUnsafeInteger: boolean;
  /** One `CELL_KIND` character code per data row, grown as rows arrive. */
  cellKinds: Uint8Array;
};

/** What has been read of a worksheet so far. Updated in place per cell. */
export type TableScan = Pick<
  ScanOptions,
  "expectedColumnCount" | "hasHeader" | "rowsToSkip" | "workbook"
> & {
  /** The end of the last piece, which may hold only part of a cell. */
  unread: string;
  isDone: boolean;
  row: number;
  column: number;
  /** The first row that is not skipped, once a row with cells is found. */
  tableRow: number | undefined;
  firstDataRow: number;
  lastDataRow: number;
  firstColumn: number;
  lastColumn: number;
  /** Column span declared in `<dimension>`, if valid. */
  dimensionColumns: { first: number; last: number } | undefined;
  columns: Map<number, ColumnScan>;
  headerKinds: Map<number, XlsxCellKind>;
  misreadColumns: Set<number>;
};
