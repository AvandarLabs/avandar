import { prop } from "@avandar/utils";

type FormatKind = "general" | "calendar" | "datetime" | "clock" | "measure";

/** A parsed number format, reused for every cell sharing a worksheet style. */
export type XlsxFormatClassifier = (value?: number) => FormatKind;

type Section = {
  kind: FormatKind;
  condition?: { operator: string; threshold: number };
  conditional: boolean;
};

function _sectionEvidence({
  raw,
  masked,
}: {
  raw: string;
  masked: string;
}): Section {
  const condition = /\[(<=|>=|<>|<|>|=)(-?\d+(?:\.\d+)?)\]/.exec(masked);
  const tokens = masked.toLowerCase().replace(/\[(?![hms]+\])[^\]]*\]/g, "");
  const hasClock = /[hs]|\[m+\]|am\/pm|a\/p/.test(tokens);
  const calendarTokens = tokens.replace(/\[[hms]+\]/g, "");
  const hasCalendar =
    /[yd]|m{3,}/.test(calendarTokens) ||
    (!hasClock && /m/.test(calendarTokens));
  const kind = /^general$/i.test(raw)
    ? "general"
    : hasCalendar
      ? hasClock
        ? "datetime"
        : "calendar"
      : hasClock
        ? "clock"
        : "measure";
  return {
    kind,
    conditional: /\[(?:[<>]=?|=)/.test(masked),
    condition: condition
      ? { operator: condition[1]!, threshold: Number(condition[2]) }
      : undefined,
  };
}

function _readSection({
  format,
  start,
}: {
  format: string;
  start: number;
}): { section: Section; end: number } | undefined {
  const visible: string[] = [];
  let cursor = start;
  let plain = start;
  // oxlint-disable-next-line avandar/require-imperative-reason -- token cursor
  while (cursor < format.length) {
    const char = format.charAt(cursor);
    if (char === ";") {
      break;
    }
    if (char === "[") {
      const end = format.indexOf("]", cursor + 1);
      if (end < 0 || format.slice(cursor + 1, end).includes("[")) {
        return undefined;
      }
      cursor = end + 1;
      continue;
    }
    if (char === '"' || char === "\\" || char === "_" || char === "*") {
      visible.push(format.slice(plain, cursor));
      const end = char === '"' ? format.indexOf('"', cursor + 1) : cursor + 1;
      if (end < 0 || end >= format.length) {
        return undefined;
      }
      cursor = end + 1;
      plain = cursor;
      continue;
    }
    cursor++;
  }
  visible.push(format.slice(plain, cursor));
  return {
    section: _sectionEvidence({
      raw: format.slice(start, cursor),
      masked: visible.join(""),
    }),
    end: cursor,
  };
}

function _matchesCondition({
  condition,
  value,
}: {
  condition: Section["condition"];
  value: number;
}): boolean {
  if (!condition) {
    return true;
  }
  const { operator, threshold } = condition;
  switch (operator) {
    case "<":
      return value < threshold;
    case ">":
      return value > threshold;
    case "<=":
      return value <= threshold;
    case ">=":
      return value >= threshold;
    case "<>":
      return value !== threshold;
    default:
      return value === threshold;
  }
}

/** Builds a classifier that maps a worksheet number format to a format kind. */
function makeXlsxFormatClassifierFromFormat(
  format: string | undefined,
): XlsxFormatClassifier {
  if (format === undefined || /^general$/i.test(format)) {
    return () => {
      return "general";
    };
  }
  const sections: Section[] = [];
  let start = 0;
  // oxlint-disable-next-line avandar/require-imperative-reason -- section step
  while (start <= format.length) {
    const parsed = _readSection({ format, start });
    if (!parsed || sections.length === 4) {
      return () => {
        return "measure";
      };
    }
    sections.push(parsed.section);
    start = parsed.end + 1;
  }
  const numeric = sections.slice(0, 3);
  const conditional = numeric.some(prop("conditional"));
  return (value = 0) => {
    const active = conditional
      ? numeric.find((section) => {
          return _matchesCondition({ condition: section.condition, value });
        })
      : numeric[
          value < 0 && numeric.length > 1
            ? 1
            : value === 0 && numeric.length > 2
              ? 2
              : 0
        ];
    return active?.kind ?? "measure";
  };
}

/** Classifies Excel number-format evidence for workbook preparation. */
function getXlsxFormatKindFromFormat({
  format,
  value = 0,
}: {
  format: string | undefined;
  value?: number;
}): FormatKind {
  return makeXlsxFormatClassifierFromFormat(format)(value);
}

const DAY_MS = 86400000;

/** Decodes an Excel serial using the workbook calendar and wall-clock time. */
function makeXlsxCalendarStringsFromSerial({
  value,
  date1904,
}: Readonly<{
  value: number;
  date1904: boolean;
}>): { date: string; timestamp: string } | undefined {
  if (!Number.isFinite(value) || value < (date1904 ? 0 : 1)) {
    return undefined;
  }
  const day = Math.floor(value);
  const time = Math.round((value - day) * DAY_MS);
  const carriedDay = day + Number(time === DAY_MS);
  if (!date1904 && (day === 60 || carriedDay === 60)) {
    return undefined;
  }
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
  const adjustedDay = carriedDay - Number(!date1904 && carriedDay > 60);
  const timestamp = epoch + adjustedDay * DAY_MS + (time % DAY_MS);
  if (timestamp > Date.UTC(9999, 11, 31, 23, 59, 59, 999)) {
    return undefined;
  }
  const iso = new Date(timestamp).toISOString();
  return {
    date: iso.slice(0, 10),
    timestamp: iso.slice(0, -1).replace("T", " "),
  };
}

/**
 * Excel number-format classification and serial-date decoding.
 *
 * Used by `readXlsxWorksheet` and `XlsxCellEvidence`.
 */
export const XlsxCalendar = {
  /** Builds a classifier from a worksheet number format to a format kind. */
  makeXlsxFormatClassifierFromFormat,

  /** Classifies a worksheet number format and optional serial value. */
  getXlsxFormatKindFromFormat,

  /** Decodes an Excel serial with the workbook calendar and wall-clock time. */
  makeXlsxCalendarStringsFromSerial,
};
