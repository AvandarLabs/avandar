import {
  classifyXlsxFormat,
  decodeXlsxSerial,
} from "../xlsxCalendar/xlsxCalendar";
import type { DuckDbColumnSchema } from "@/clients/DuckDbClient/DuckDbClient.types";
import type * as XLSX from "xlsx";

type CellType = "VARCHAR" | "BIGINT" | "DOUBLE" | "BOOLEAN";

/** Determines whether a workbook cell contributes data. */
export function isXlsxCellPresent(
  cell: XLSX.CellObject | undefined,
): cell is XLSX.CellObject {
  return (
    cell !== undefined &&
    cell.t !== "z" &&
    (cell.v != null || (cell.t === "e" && cell.w != null))
  );
}

/** Reads raw cell values, preserving Excel error text. */
export function getXlsxCellValue(cell: XLSX.CellObject): unknown {
  return cell.t === "e" ? (cell.w ?? String(cell.v)) : cell.v;
}

function _type(cell: XLSX.CellObject): CellType {
  const value = getXlsxCellValue(cell);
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

function _hasCalendar(cell: XLSX.CellObject): boolean {
  const format = classifyXlsxFormat(
    typeof cell.z === "string" ? cell.z : undefined,
    typeof cell.v === "number" ? cell.v : undefined,
  );
  return (
    cell.t === "d" ||
    (cell.t === "n" && (format === "calendar" || format === "datetime"))
  );
}

function _decodeNative(value: unknown): CalendarValue | undefined {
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
  return {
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
    const decoded = _decodeNative(cell.v);
    const format = classifyXlsxFormat(
      typeof cell.z === "string" ? cell.z : undefined,
    );
    return decoded && (format === "datetime" || format === "clock")
      ? { ...decoded, type: "TIMESTAMP" }
      : decoded;
  }
  const format = classifyXlsxFormat(
    typeof cell.z === "string" ? cell.z : undefined,
    typeof cell.v === "number" ? cell.v : undefined,
  );
  if (
    cell.t !== "n" ||
    typeof cell.v !== "number" ||
    !["general", "calendar", "datetime"].includes(format)
  ) {
    return undefined;
  }
  const decoded = decodeXlsxSerial({ value: cell.v, date1904 });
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
export function addXlsxColumnEvidence({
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
export function getXlsxColumnType(
  evidence: ColumnEvidence | undefined,
): DuckDbColumnSchema["column_type"] {
  if (evidence?.hasCalendar) {
    return evidence.calendarEligible ? evidence.calendarType : "VARCHAR";
  }
  return evidence?.type ?? "VARCHAR";
}

/** Normalizes a cell using its final column type for preview and CSV. */
export function getNormalizedXlsxCellValue({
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
  const value = getXlsxCellValue(cell);
  return type === "VARCHAR" ? String(value) : value;
}
