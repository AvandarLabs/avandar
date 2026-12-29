import { formatNumber } from "@avandar/utils";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import { formatChartNumber } from "@/lib/ui/viz/formatChartNumber/formatChartNumber";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import type { FormattableTimezone, UnknownDataFrame } from "@avandar/utils";

/** The AG Grid column definition a `DataGrid` builds for each field. */
export type DataGridColumnDef = {
  field: string;
  headerName: string;
  filter: true;
  valueFormatter: (params: { value: unknown }) => string;
};

/**
 * How a per-period cell reads. The grid cannot call a hook, so a component
 * that can supplies these.
 */
export type DataGridPeriodFormatters = {
  /**
   * Labels a period (`YYYY-MM-DD`, its first day) for a period length, or
   * for an unknown one when `bucketGrain` is `undefined`.
   */
  formatPeriod: (
    bucket: string,
    bucketGrain: ConceptAttribute.BucketGrain | undefined,
  ) => string;
  /** Reads one period's value as text. */
  formatValue: (value: unknown) => string;
};

const DATE_ONLY_FORMAT = "YYYY-MM-DD";
const MILLISECONDS_PER_DAY = 86_400_000;

/**
 * Column names whose whole numbers are labels rather than amounts, such as
 * `UID`, `FIPS`, or `country_code`. Grouping their digits turns a FIPS code
 * of 1001 into "1,001".
 */
const IDENTIFIER_COLUMN_NAME_REGEX =
  /(?:^|[^a-z])(?:id|uid|fips|zip|zipcode|postcode|code\d*)$/i;

/**
 * Column names that may hold a year, such as `year` or `fiscal_year`. A name
 * like `total_deaths_last_year` also ends in "year" and holds a count, so a
 * value in one of these columns only reads as a year when it has four digits.
 */
const YEAR_COLUMN_NAME_REGEX = /(?:^|[^a-z])(?:year|yr)$/i;

/**
 * How one number in the grid reads. Whole numbers show no decimals, so a count
 * of 63,437 deaths does not read as "63,437.00", and ids, codes, and years
 * show plain digits, so the year 2020 does not read as "2,020".
 */
function _formatGridNumber({
  value,
  columnName,
}: {
  value: number;
  columnName: string;
}): string {
  if (!Number.isInteger(value)) {
    return formatChartNumber(value);
  }
  const isYear =
    YEAR_COLUMN_NAME_REGEX.test(columnName) && value >= 1000 && value <= 9999;
  return isYear || IDENTIFIER_COLUMN_NAME_REGEX.test(columnName)
    ? String(value)
    : formatNumber(value, { maximumFractionDigits: 0 });
}

/**
 * The texts of the items in a list cell. A nested list is flattened into the
 * same run of items, and a NULL item is left out, so it never leaves a stray
 * separator.
 */
function _listItemTexts({
  items,
  columnName,
}: {
  items: readonly unknown[];
  columnName: string;
}): string[] {
  return items.flatMap((item) => {
    if (Array.isArray(item)) {
      return _listItemTexts({ items: item, columnName });
    }
    return item == null ? [] : [_formatCellValue({ value: item, columnName })];
  });
}

/**
 * A struct cell as JSON, so its fields read as `{"lat":1.5}` rather than
 * `[object Object]`. A bigint becomes its digits. A value with its own
 * `toJSON`, such as an Arrow struct row, is read through it. A value JSON
 * cannot represent, such as a circular object or one whose `toJSON` throws,
 * falls back to its plain text, so a cell never throws or renders undefined.
 */
function _formatStructValue(value: object): string {
  try {
    // TypeScript types `JSON.stringify` as returning a string, but it
    // returns undefined when a value's `toJSON` returns undefined.
    const json = JSON.stringify(value, (_key, fieldValue: unknown) => {
      return typeof fieldValue === "bigint" ? String(fieldValue) : fieldValue;
    }) as string | undefined;
    if (json !== undefined) {
      return json;
    }
  } catch {
    // Fall through to the plain text below.
  }
  try {
    return String(value);
  } catch {
    return "[object]";
  }
}

/**
 * The text of one non-date cell. A list, such as a case type field that
 * keeps every value, shows its values separated by semicolons, which never
 * collide with a number's thousands separator. An empty list is blank. A
 * struct shows as JSON, while a typed array keeps its comma-separated values.
 */
function _formatCellValue({
  value,
  columnName,
}: {
  value: unknown;
  columnName: string;
}): string {
  if (Array.isArray(value)) {
    return _listItemTexts({ items: value, columnName }).join("; ");
  }
  if (typeof value === "number") {
    return _formatGridNumber({ value, columnName });
  }
  if (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Date) &&
    !ArrayBuffer.isView(value)
  ) {
    return _formatStructValue(value);
  }
  return value == null ? "" : String(value);
}

/**
 * A per-period cell as `period: value` pairs joined like a list's values, or
 * `undefined` for any other value. An empty list is left to the list
 * formatting, which shows it blank.
 */
function _formatPeriodsCell(
  options: Readonly<{
    value: unknown;
    bucketGrain: ConceptAttribute.BucketGrain | undefined;
    periodFormatters: DataGridPeriodFormatters;
  }>,
): string | undefined {
  const { value, bucketGrain, periodFormatters } = options;
  const entries = ConceptAttribute.toBucketedListEntries(value);
  if (!entries || entries.length === 0) {
    return undefined;
  }
  return entries
    .map((entry) => {
      const period = periodFormatters.formatPeriod(entry.bucket, bucketGrain);
      return `${period}: ${periodFormatters.formatValue(entry.value)}`;
    })
    .join("; ");
}

/**
 * Whether every value in a date column falls on midnight UTC, which is how a
 * `DATE` or a day, month, or year bucket from `date_trunc` arrives. Those
 * columns show only the date, since a `00:00:00` on every row says nothing.
 */
function _isDateOnlyColumn(
  options: Readonly<{ data: UnknownDataFrame; field: string }>,
): boolean {
  let hasValue = false;
  const isEveryValueMidnight = options.data.every((row) => {
    const value = row[options.field];
    if (value === null || value === undefined) {
      return true;
    }
    hasValue = true;
    const epochMs =
      typeof value === "number" ? value : new Date(value as never).getTime();
    return Number.isFinite(epochMs) && epochMs % MILLISECONDS_PER_DAY === 0;
  });
  return hasValue && isEveryValueMidnight;
}

type ColumnDefsOptions = Readonly<{
  columnNames: readonly string[];
  data: UnknownDataFrame;
  dateColumns: ReadonlySet<string> | undefined;
  dateFormat: string;
  timezone?: FormattableTimezone;
  /** The period of each per-period column, by column name. */
  bucketGrains?: Readonly<Record<string, ConceptAttribute.BucketGrain>>;
  /**
   * How to read a per-period cell. Without it, a per-period cell reads like
   * any other value.
   */
  periodFormatters?: DataGridPeriodFormatters;
}>;

/** The AG Grid column definition of one field. */
function _makeColumnDef({
  options,
  field,
}: {
  options: ColumnDefsOptions;
  field: string;
}): DataGridColumnDef {
  const { data, dateColumns, dateFormat, timezone, periodFormatters } = options;
  const isDate = dateColumns?.has(field) ?? false;
  const columnDateFormat =
    isDate && _isDateOnlyColumn({ data, field })
      ? DATE_ONLY_FORMAT
      : dateFormat;
  const formatValue = isDate
    ? (value: unknown) => {
        return formatQueryResultDate(value, {
          format: columnDateFormat,
          timezone,
        });
      }
    : (value: unknown) => {
        return _formatCellValue({ value, columnName: field });
      };
  return {
    field: field,
    headerName: field,
    filter: true,
    valueFormatter: (params: { value: unknown }) => {
      // First, so a per-period field of dates is never read as one date.
      return (
        (periodFormatters &&
          _formatPeriodsCell({
            value: params.value,
            bucketGrain: options.bucketGrains?.[field],
            periodFormatters,
          })) ??
        formatValue(params.value)
      );
    },
  };
}

/**
 * Builds the AG Grid column definitions for a `DataGrid`, including how each
 * cell's value is displayed. A clipped column title is shown by
 * `DataGridColumnTitle`, not by the grid's own tooltip.
 *
 * Dates render through `formatQueryResultDate`, so a stored date shows on its
 * own calendar day for every user. A per-period cell shows its periods
 * through `periodFormatters`.
 */
export function makeDataGridColumnDefs(
  options: ColumnDefsOptions,
): DataGridColumnDef[] {
  return options.columnNames.map((field) => {
    return _makeColumnDef({ options, field });
  });
}
