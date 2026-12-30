import type { XlsxNumberFormatKind } from "@/clients/DuckDbClient/xlsxParse/XlsxNumberFormat/XlsxNumberFormat";

/**
 * What a worksheet cell holds. Each value is one character, because
 * `XlsxSql.makeCellKindsFileFromTable` writes a line of them per row for
 * DuckDB.
 *
 * A number is a `measure` when it has a number format of its own, or is
 * outside the range Excel uses for dates. Any other number is a date if its
 * column holds dates.
 */
export const CELL_KIND = {
  /** No value. */
  blank: "-",
  /** A true or false value. */
  boolean: "b",
  /** A calendar date, stored as a day count or as an ISO date. */
  date: "d",
  /** A number that cannot be a date. */
  measure: "m",
  /** A number that could be a date, and has no format to say. */
  number: "n",
  /** Text, an error, or anything that is not a valid value of its type. */
  text: "t",
  /** A calendar date with a time of day. */
  timestamp: "s",
} as const;

/** One of the `CELL_KIND` characters. */
export type XlsxCellKind = (typeof CELL_KIND)[keyof typeof CELL_KIND];

/** The DuckDB types a worksheet column can take. */
export type XlsxColumnType =
  | "BIGINT"
  | "BOOLEAN"
  | "DATE"
  | "DOUBLE"
  | "TIMESTAMP"
  | "VARCHAR";

/** What the scan has seen so far in one worksheet column. */
export type XlsxColumnEvidence = {
  kinds: ReadonlySet<XlsxCellKind>;
  hasFraction: boolean;
  hasUnsafeInteger: boolean;
};

type RawCell = {
  /** The cell's `t` attribute. */
  type: string;
  /** The text of the cell's `<v>`, or `undefined` when it is empty. */
  value: string | undefined;
  /** Whether the cell carries its text inline, in an `<is>`. */
  isInline: boolean;
  format: XlsxNumberFormatKind;
  isDate1904: boolean;
};

const DECIMAL_NUMBER =
  /^[ \t\r\n]*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?[ \t\r\n]*$/;
const ISO_DATE =
  /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?:Z|[+-]\d{2}:\d{2})?)?$/;
const MIDNIGHT = /^00:00:00(?:\.0+)?$/;

/** The serial of 9999-12-31 plus one day, in the 1900 and 1904 systems. */
const SERIAL_LIMIT_1900 = 2_958_466;
const SERIAL_LIMIT_1904 = 2_957_004;

/**
 * Whether Excel can show `value` as a date. The 1900 system starts at 1 and
 * counts a 29 February 1900 that never existed as day 60.
 */
function _isDateSerial({
  value,
  isDate1904,
}: {
  value: number;
  isDate1904: boolean;
}): boolean {
  if (isDate1904) {
    return value >= 0 && value < SERIAL_LIMIT_1904;
  }
  const isImaginaryLeapDay = value >= 60 && value < 61;
  return value >= 1 && value < SERIAL_LIMIT_1900 && !isImaginaryLeapDay;
}

function _getNumberKind({
  value,
  format,
  isDate1904,
}: {
  value: string;
  format: XlsxNumberFormatKind;
  isDate1904: boolean;
}): XlsxCellKind {
  if (!DECIMAL_NUMBER.test(value)) {
    return CELL_KIND.text;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return CELL_KIND.text;
  }
  if (format === "number" || !_isDateSerial({ value: number, isDate1904 })) {
    return CELL_KIND.measure;
  }
  if (format === "general") {
    return CELL_KIND.number;
  }
  return format === "timestamp" || !Number.isInteger(number)
    ? CELL_KIND.timestamp
    : CELL_KIND.date;
}

function _getIsoDateKind({
  value,
  format,
}: {
  value: string;
  format: XlsxNumberFormatKind;
}): XlsxCellKind {
  const [, date, clock] = ISO_DATE.exec(value) ?? [];
  const moment = new Date(`${date}T${clock ?? "00:00:00"}Z`);
  // A day that does not exist, such as 30 February, rolls over or is invalid.
  if (date === undefined || moment.getUTCDate() !== Number(date.slice(-2))) {
    return CELL_KIND.text;
  }
  const isDateOnly =
    clock === undefined || (format === "date" && MIDNIGHT.test(clock));
  return isDateOnly && format !== "timestamp"
    ? CELL_KIND.date
    : CELL_KIND.timestamp;
}

/**
 * Decides what one cell holds from its type, its value, and its number format.
 *
 * Called only by `scanXlsxSheet`.
 */
function getXlsxCellKindFromCell(cell: Readonly<RawCell>): XlsxCellKind {
  const { type, value, format, isDate1904 } = cell;
  if (cell.isInline) {
    return CELL_KIND.text;
  }
  if (value === undefined) {
    return CELL_KIND.blank;
  }
  switch (type) {
    case "n":
      return _getNumberKind({ value, format, isDate1904 });
    case "d":
      return _getIsoDateKind({ value, format });
    case "b":
      return /^(?:[01]|true|false)$/.test(value)
        ? CELL_KIND.boolean
        : CELL_KIND.text;
    case "s":
      return value.trim() === "" ? CELL_KIND.blank : CELL_KIND.text;
    default:
      return CELL_KIND.text;
  }
}

/**
 * Chooses the narrowest type that keeps every cell of a column.
 *
 * Any text makes the column text, so codes such as `0012` survive. Numbers
 * without a format join the dates around them, and a number with its own
 * format makes the column text instead of a wrong date. Called only by
 * `xlsxTableHelpers`.
 */
function getXlsxColumnTypeFromEvidence(
  evidence: Readonly<XlsxColumnEvidence>,
): XlsxColumnType {
  const { kinds, hasFraction, hasUnsafeInteger } = evidence;
  const hasBoolean = kinds.has(CELL_KIND.boolean);
  if (
    kinds.size === 0 ||
    kinds.has(CELL_KIND.text) ||
    (hasBoolean && kinds.size > 1)
  ) {
    return "VARCHAR";
  }
  if (hasBoolean) {
    return "BOOLEAN";
  }
  const hasTimestamp = kinds.has(CELL_KIND.timestamp);
  if (hasTimestamp || kinds.has(CELL_KIND.date)) {
    if (kinds.has(CELL_KIND.measure)) {
      return "VARCHAR";
    }
    return hasTimestamp || hasFraction ? "TIMESTAMP" : "DATE";
  }
  return hasFraction || hasUnsafeInteger ? "DOUBLE" : "BIGINT";
}

/**
 * Classifies worksheet cells and derives column types from scan evidence.
 *
 * Called by `scanXlsxSheet` and `xlsxTableHelpers`.
 */
export const XlsxCellKind = {
  /** Decides what one cell holds from its type, value, and number format. */
  getXlsxCellKindFromCell,

  /** Chooses the narrowest DuckDB type that keeps every cell of a column. */
  getXlsxColumnTypeFromEvidence,
};
