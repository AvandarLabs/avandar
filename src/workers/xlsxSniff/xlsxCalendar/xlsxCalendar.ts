type FormatKind = "general" | "calendar" | "datetime" | "clock" | "measure";

function _splitFormat(format: string): string[] {
  const matches = Array.from(
    format.matchAll(/((?:[^;"\\_*]|"[^"]*"|[\\_*].)*)(;|$)/g),
  );
  const sections = matches.filter((match, index) => {
    return index === 0 || match[0] !== "" || matches[index - 1]?.[2] === ";";
  });
  const consumed = sections.reduce((length, match) => {
    return length + match[0].length;
  }, 0);
  return consumed === format.length
    ? sections.map((match) => {
        return match[1]!;
      })
    : [format];
}

function _matchesCondition({
  section,
  value,
}: {
  section: string;
  value: number;
}): boolean {
  const condition = /\[(<=|>=|<>|<|>|=)(-?\d+(?:\.\d+)?)\]/.exec(section);
  if (!condition) {
    return true;
  }
  const threshold = Number(condition[2]);
  switch (condition[1]) {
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

function _activeFormat({
  format,
  value,
}: {
  format: string;
  value: number;
}): string | undefined {
  const sections = _splitFormat(format);
  const numeric = sections.slice(0, 3);
  const masked = numeric.map((section) => {
    return section.replace(/"[^"]*"|\\.|_.|\*./g, "");
  });
  const conditional = masked.some((section) => {
    return /\[(?:[<>]=?|=)/.test(section);
  });
  return conditional
    ? numeric[
        masked.findIndex((section) => {
          return _matchesCondition({ section, value });
        })
      ]
    : numeric[
        value < 0 && numeric.length > 1
          ? 1
          : value === 0 && numeric.length > 2
            ? 2
            : 0
      ];
}

/** Classifies Excel number-format evidence for workbook preparation. */
export function classifyXlsxFormat(
  format: string | undefined,
  value = 0,
): FormatKind {
  if (format === undefined || /^general$/i.test(format)) {
    return "general";
  }
  const active = _activeFormat({ format, value });
  if (active !== undefined && /^general$/i.test(active)) {
    return "general";
  }
  if (active === undefined) {
    return "measure";
  }
  const tokens = active
    .toLowerCase()
    .replace(/"[^"]*"|\\.|_.|\*./g, "")
    .replace(/\[(?![hms]+\])[^\]]*\]/g, "");
  const hasClock = /[hs]|\[m+\]|am\/pm|a\/p/.test(tokens);
  const calendarTokens = tokens.replace(/\[[hms]+\]/g, "");
  const hasCalendar =
    /[yd]|m{3,}/.test(calendarTokens) ||
    (!hasClock && /m/.test(calendarTokens));
  if (hasCalendar) {
    return hasClock ? "datetime" : "calendar";
  }
  return hasClock ? "clock" : "measure";
}

const DAY_MS = 86400000;

/** Decodes an Excel serial using the workbook calendar and wall-clock time. */
export function decodeXlsxSerial({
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
