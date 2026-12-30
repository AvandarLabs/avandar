import { getColumnNameWords } from "@/lib/agent/dataAgent/getColumnNameWords/getColumnNameWords";
import { ColumnProfileSql } from "@/lib/dataDictionaries/ColumnProfileSql/ColumnProfileSql";
import type { ColumnFormat } from "@/lib/agent/dataAgent/columnDetails/ColumnDetails";

/** What a sample of a column's filled values looks like. */
export type ColumnFormatSample = {
  /** Filled values in the sample. */
  sampledCount: number;
  /** Values that read with each of `ColumnProfileSql.DATE_FORMATS`. */
  dateCounts: readonly number[];
  /** Values that read as a number. */
  numberCount: number;
  /** Values that read as a number in the range Excel day counts use. */
  serialCount: number;
};

/** The share of sampled values a format must fit. */
const MIN_FORMAT_SHARE = 0.9;

/** Words that name a date in the app's languages that use Latin letters. */
const DATE_WORDS: ReadonlySet<string> = new Set([
  "date",
  "dates",
  "datetime",
  "fecha",
  "fechas",
  "tarehe",
]);

/** Words that name a date in Arabic and Chinese, matched anywhere. */
const DATE_TERMS: readonly string[] = ["تاريخ", "日期", "时间", "時間"];

/**
 * Portuguese writes a date column as `Data` or `Data de ...`. English uses
 * "data" for anything, so the word counts only in those two forms.
 */
const PORTUGUESE_DATE_PATTERN = /^data( d[aeo]s? .+)?$/;

function _isDateColumnName(columnName: string): boolean {
  const words = getColumnNameWords(columnName);
  const name = words.join(" ");
  return (
    words.some((word) => {
      return DATE_WORDS.has(word);
    }) ||
    DATE_TERMS.some((term) => {
      return name.includes(term);
    }) ||
    PORTUGUESE_DATE_PATTERN.test(name)
  );
}

function _isDayFirst(format: string): boolean {
  return format.startsWith("%d");
}

/** The date format that fits the sample, if one does. */
function _getTextDateFormat({
  sample,
  hasEnough,
}: {
  sample: ColumnFormatSample;
  hasEnough: (count: number) => boolean;
}): ColumnFormat | undefined {
  const fitting = ColumnProfileSql.DATE_FORMATS.filter((_format, index) => {
    return hasEnough(sample.dateCounts[index] ?? 0);
  });
  const format = fitting[0];
  return format === undefined
    ? undefined
    : {
        kind: "text_date",
        format,
        isDayMonthAmbiguous: !_isDayFirst(format) && fitting.some(_isDayFirst),
      };
}

/**
 * How a column's values must be read, from a sample of them: Excel day
 * counts under a name that says date, dates as text, or numbers as text.
 * Undefined when the values need no conversion or fit no format. Called by
 * `ColumnDetailsSql` once per column.
 */
export function detectColumnFormat(
  options: Readonly<{
    columnName: string;
    dataType: string;
    sample: ColumnFormatSample;
  }>,
): ColumnFormat | undefined {
  const { columnName, dataType, sample } = options;
  const hasEnough = (count: number): boolean => {
    return (
      sample.sampledCount > 0 && count / sample.sampledCount >= MIN_FORMAT_SHARE
    );
  };
  if (hasEnough(sample.serialCount) && _isDateColumnName(columnName)) {
    return { kind: "excel_serial_date" };
  }
  if (dataType !== "varchar") {
    return undefined;
  }
  return (
    _getTextDateFormat({ sample, hasEnough }) ??
    (hasEnough(sample.numberCount) ? { kind: "text_number" } : undefined)
  );
}
