/** What a cell's number format says about the number it holds. */
export type XlsxNumberFormatKind = "general" | "number" | "date" | "timestamp";

const DATE_FORMAT_IDS: ReadonlySet<number> = new Set([
  14, 15, 16, 17, 27, 28, 29, 30, 31, 36, 50, 51, 54, 57, 58, 71, 72, 73, 74,
  81,
]);
const TIMESTAMP_FORMAT_IDS: ReadonlySet<number> = new Set([22, 77]);

/** Quoted text, escaped characters, padding, and colors or conditions. */
const FORMAT_LITERALS = /"[^"]*"|\\.|_.|\*.|\[(?![hms]+\])[^\]]*\]/gi;

/**
 * Reads the kind of a custom format from its code.
 *
 * Only the first section decides, because Excel applies it to positive
 * numbers and every date is one. A lone `m` is a month unless hours or
 * seconds are present, when it is minutes.
 */
function fromFormatCode(formatCode: string): XlsxNumberFormatKind {
  if (/^general$/i.test(formatCode)) {
    return "general";
  }
  const withoutLiterals = formatCode.replace(FORMAT_LITERALS, "");
  const tokens = withoutLiterals.split(";")[0]!.toLowerCase();
  if (/["\\_*]/.test(tokens)) {
    return "number";
  }
  const hasClock = /[hs]|\[m+\]/.test(tokens);
  const hasCalendar =
    /[yd]|m{3,}/.test(tokens) || (!hasClock && tokens.includes("m"));
  if (!hasCalendar) {
    return "number";
  }
  return hasClock ? "timestamp" : "date";
}

/** Reads the kind of a format Excel defines by number instead of by code. */
function fromBuiltInFormatId(formatId: number): XlsxNumberFormatKind {
  if (formatId === 0) {
    return "general";
  }
  if (TIMESTAMP_FORMAT_IDS.has(formatId)) {
    return "timestamp";
  }
  return DATE_FORMAT_IDS.has(formatId) ? "date" : "number";
}

/**
 * Classifies Excel number formats as dates, timestamps, or plain numbers.
 *
 * Called only by `readXlsxPackage`, which resolves every cell style once.
 */
export const XlsxNumberFormat = {
  /** Reads the kind of a custom format from its code. */
  fromFormatCode,

  /** Reads the kind of a format Excel defines by number instead of by code. */
  fromBuiltInFormatId,
};
