import { XlsxImportError } from "@/clients/DuckDbClient/xlsxParse/XlsxImportError";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type {
  PreparedXlsx,
  SniffXlsxOptions,
} from "@/clients/DuckDbClient/xlsxParse/sniffXlsx";

const SHEET_NAME = "Todas";
/** Two title rows and the header come before the only data row. */
const ROWS_BEFORE_DATA = 3;
const COLUMN_TYPES = {
  cases: "BIGINT",
  rate: "DOUBLE",
  day: "DATE",
  at: "TIMESTAMP",
  flag: "BOOLEAN",
  note: "VARCHAR",
} as const satisfies Record<string, DuckDbColumnSchema["column_type"]>;
const ROW = {
  cases: 1,
  rate: 1.25,
  day: "2026-01-05",
  at: "2026-01-05 06:00:00.000",
  flag: false,
  note: "0012",
};

/**
 * Stands in for `sniffXlsxFile` in tests of what happens to its result: one
 * sheet named `Todas`, with one row and a column of every type.
 */
export async function sniffXlsxFixture(
  options: Readonly<
    Pick<SniffXlsxOptions, "maxPreviewRows" | "rowsToSkip" | "sheet">
  >,
): Promise<PreparedXlsx> {
  if ((options.sheet ?? SHEET_NAME) !== SHEET_NAME) {
    throw new XlsxImportError({ code: "sheet-missing" });
  }
  const sheets = { sheets: [SHEET_NAME], defaultSheet: SHEET_NAME };
  if ((options.rowsToSkip ?? 0) >= ROWS_BEFORE_DATA) {
    return {
      ...sheets,
      columns: [],
      previewRows: [],
      rowCount: 0,
      parquetData: undefined,
    };
  }
  return {
    ...sheets,
    columns: Object.entries(COLUMN_TYPES).map(([name, type]) => {
      return {
        column_name: name,
        column_type: type,
        null: "YES",
        key: null,
        default: null,
        extra: null,
      };
    }),
    previewRows: [ROW].slice(0, options.maxPreviewRows),
    rowCount: 1,
    parquetData: new Blob(["parquet"]),
  };
}
