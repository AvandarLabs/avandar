import * as XLSX from "xlsx";
import { XlsxCalendar } from "../xlsxCalendar/XlsxCalendar/XlsxCalendar";
import type { XlsxCell } from "../xlsxCalendar/readXlsxRows";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";

type CellType = "VARCHAR" | "BIGINT" | "DOUBLE" | "BOOLEAN";

/** Determines whether a workbook cell contributes data. */
function isXlsxCellPresent(
  cell: XLSX.CellObject | undefined,
): cell is XLSX.CellObject {
  return (
    cell !== undefined &&
    cell.t !== "z" &&
    (cell.v != null || (cell.t === "e" && cell.w != null))
  );
}

/** Reads raw cell values, preserving Excel error text. */
function getXlsxCellValueFromCell(cell: XLSX.CellObject): unknown {
  return cell.t === "e" ? (cell.w ?? String(cell.v)) : cell.v;
}

function _type(cell: XLSX.CellObject): CellType {
  const value = getXlsxCellValueFromCell(cell);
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

type CalendarType = "DATE" | "TIMESTAMP";
type CalendarValue = { type: CalendarType; date: string; timestamp: string };
/** Accumulated type evidence for one workbook column. */
export type ColumnEvidence = {
  type: CellType;
  hasCalendar: boolean;
  calendarType: CalendarType;
  calendarEligible: boolean;
};

function _cellFormat({ cell, value }: { cell: XlsxCell; value?: number }) {
  return (
    cell.classifyFormat?.(value) ??
    XlsxCalendar.getXlsxFormatKindFromFormat({
      format: typeof cell.z === "string" ? cell.z : undefined,
      value,
    })
  );
}

function _hasCalendar(cell: XlsxCell): boolean {
  if (cell.t === "d") {
    return true;
  }
  if (cell.t !== "n") {
    return false;
  }
  const format = _cellFormat({
    cell,
    value: typeof cell.v === "number" ? cell.v : undefined,
  });
  return format === "calendar" || format === "datetime";
}

function _decodeNative({
  value,
  date1904,
}: {
  value: unknown;
  date1904: boolean;
}): (CalendarValue & { serial: number }) | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const match =
    /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2})(?:\.(\d+))?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(
      value,
    );
  if (!match) {
    return undefined;
  }
  const date = match[1]!;
  const clock = match[2] ?? "00:00:00";
  const parsed = Date.parse(`${date}T${clock}Z`);
  if (
    !Number.isFinite(parsed) ||
    new Date(parsed).toISOString().slice(0, 19) !== `${date}T${clock}`
  ) {
    return undefined;
  }
  const millis =
    Number((match[3] ?? "").padEnd(3, "0").slice(0, 3)) +
    Number((match[3]?.[3] ?? "0") >= "5");
  const iso = new Date(parsed + millis).toISOString();
  if (iso.length !== 24) {
    return undefined;
  }
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
  const serial =
    (parsed - epoch) / 86400000 +
    Number(!date1904 && parsed >= Date.UTC(1900, 2, 1)) +
    Number(`0.${match[3] ?? "0"}`) / 86400;
  return {
    serial,
    type: match[2] ? "TIMESTAMP" : "DATE",
    date: iso.slice(0, 10),
    timestamp: iso.slice(0, -1).replace("T", " "),
  };
}

function _calendarValue({
  cell,
  date1904,
}: {
  cell: XLSX.CellObject;
  date1904: boolean;
}): CalendarValue | undefined {
  if (cell.t === "d") {
    const decoded = _decodeNative({ value: cell.v, date1904 });
    const format = _cellFormat({ cell, value: decoded?.serial });
    return decoded && (format === "datetime" || format === "clock")
      ? { ...decoded, type: "TIMESTAMP" }
      : decoded;
  }
  if (cell.t !== "n" || typeof cell.v !== "number") {
    return undefined;
  }
  const format = _cellFormat({ cell, value: cell.v });
  if (!["general", "calendar", "datetime"].includes(format)) {
    return undefined;
  }
  const decoded = XlsxCalendar.makeXlsxCalendarStringsFromSerial({
    value: cell.v,
    date1904,
  });
  return decoded
    ? {
        ...decoded,
        type:
          format === "datetime" || !Number.isInteger(cell.v)
            ? "TIMESTAMP"
            : "DATE",
      }
    : undefined;
}

/** Accumulates type evidence from a cell without retaining its value. */
function addXlsxColumnEvidence({
  previous,
  cell,
  date1904,
}: {
  previous: ColumnEvidence | undefined;
  cell: XLSX.CellObject;
  date1904: boolean;
}): ColumnEvidence {
  const calendar = _calendarValue({ cell, date1904 });
  return {
    type: _merge({ previous: previous?.type, nextType: _type(cell) }),
    hasCalendar: (previous?.hasCalendar ?? false) || _hasCalendar(cell),
    calendarType:
      previous?.calendarType === "TIMESTAMP" || calendar?.type === "TIMESTAMP"
        ? "TIMESTAMP"
        : "DATE",
    calendarEligible:
      (previous?.calendarEligible ?? true) && calendar !== undefined,
  };
}

/** Chooses a column type after all workbook evidence is collected. */
function getXlsxColumnTypeFromEvidence(
  evidence: ColumnEvidence | undefined,
): DuckDbColumnSchema["column_type"] {
  if (evidence?.hasCalendar) {
    return evidence.calendarEligible ? evidence.calendarType : "VARCHAR";
  }
  return evidence?.type ?? "VARCHAR";
}

/** Normalizes a cell using its final column type for preview and CSV. */
function getNormalizedXlsxCellValueFromCell({
  cell,
  column,
  date1904,
}: {
  cell: XLSX.CellObject;
  column: Pick<DuckDbColumnSchema, "column_type">;
  date1904: boolean;
}): unknown {
  const type = column.column_type;
  if (type === "DATE" || type === "TIMESTAMP" || _hasCalendar(cell)) {
    const calendar = _calendarValue({ cell, date1904 });
    if (calendar) {
      return (type === "VARCHAR" ? calendar.type : type) === "DATE"
        ? calendar.date
        : calendar.timestamp;
    }
  }
  const value = getXlsxCellValueFromCell(cell);
  return type === "VARCHAR" ? String(value) : value;
}

// SheetJS resolves missing built-in formats differently from type inference.
// Keep this table independent of the mutable SSF table used to read workbooks.
const LEGACY_BUILTIN_FORMATS: Record<number, string> = {
  5: '"$"#,##0_);\\("$"#,##0\\)',
  6: '"$"#,##0_);[Red]\\("$"#,##0\\)',
  7: '"$"#,##0.00_);\\("$"#,##0.00\\)',
  8: '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',
  27: "m/d/yy",
  28: "m/d/yy",
  29: "m/d/yy",
  30: "m/d/yy",
  31: "m/d/yy",
  32: "h:mm:ss",
  33: "h:mm:ss",
  34: "h:mm:ss",
  35: "h:mm:ss",
  36: "m/d/yy",
  41: '_(* #,##0_);_(* (#,##0);_(* "-"_);_(@_)',
  42: '_("$"* #,##0_);_("$"* (#,##0);_("$"* "-"_);_(@_)',
  43: '_(* #,##0.00_);_(* (#,##0.00);_(* "-"??_);_(@_)',
  44: '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)',
  50: "m/d/yy",
  51: "m/d/yy",
  52: "m/d/yy",
  53: "m/d/yy",
  54: "m/d/yy",
  55: "m/d/yy",
  56: "m/d/yy",
  57: "m/d/yy",
  58: "m/d/yy",
  59: "0",
  60: "0.00",
  61: "#,##0",
  62: "#,##0.00",
  63: '"$"#,##0_);\\("$"#,##0\\)',
  64: '"$"#,##0_);[Red]\\("$"#,##0\\)',
  65: '"$"#,##0.00_);\\("$"#,##0.00\\)',
  66: '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',
  67: "0%",
  68: "0.00%",
  69: "# ?/?",
  70: "# ??/??",
  71: "m/d/yy",
  72: "m/d/yy",
  73: "d-mmm-yy",
  74: "d-mmm",
  75: "mmm-yy",
  76: "h:mm",
  77: "h:mm:ss",
  78: "m/d/yy h:mm",
  79: "mm:ss",
  80: "[h]:mm:ss",
  81: "mmss.0",
  ...XLSX.SSF.get_table(),
};

function _legacyNativeSerial(value: string): number {
  const date = new Date(value);
  date.setTime(date.getTime() + date.getTimezoneOffset() * 60000);
  const epoch = new Date(1899, 11, 30);
  return (
    (date.getTime() -
      epoch.getTime() -
      (date.getTimezoneOffset() - epoch.getTimezoneOffset()) * 60000) /
    86400000
  );
}

/** Reconstructs the formatted header identity of an earlier SheetJS import. */
function makeLegacyXlsxHeaderFromCell({
  cell,
  date1904,
}: {
  cell: XlsxCell;
  date1904: boolean;
}): string {
  // Legacy SheetJS applies the local offset before converting to its serial.
  const value =
    cell.t === "d" && typeof cell.v === "string"
      ? _legacyNativeSerial(cell.v)
      : cell.v;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    cell.t !== "e" &&
    typeof cell.z === "string"
  ) {
    const format = cell.legacyFormat ?? cell.z;
    if (typeof format === "string" && format.length > 131072) {
      throw new Error("Workbook expanded schema budget exceeded");
    }
    try {
      const displayFormat =
        typeof format === "number"
          ? (LEGACY_BUILTIN_FORMATS[format] ?? "General")
          : format;
      return String(XLSX.SSF.format(displayFormat, value, { date1904 }));
    } catch {
      // Use the workbook cell's fallback display.
    }
  }
  return XLSX.utils.format_cell({ ...cell });
}

/**
 * Workbook cell presence, values, and inferred column types.
 *
 * Called only by `prepareXlsx` while scanning a worksheet.
 */
export const XlsxCellEvidence = {
  /** Determines whether a workbook cell contributes data. */
  isXlsxCellPresent,

  /** Reads the stored value of a workbook cell. */
  getXlsxCellValueFromCell,

  /** Adds one cell to a column's type evidence. */
  addXlsxColumnEvidence,

  /** Infers a DuckDB column type from collected evidence. */
  getXlsxColumnTypeFromEvidence,

  /** Normalizes a workbook cell for CSV output. */
  getNormalizedXlsxCellValueFromCell,

  /** Reconstructs the formatted header identity of an earlier import. */
  makeLegacyXlsxHeaderFromCell,
};
