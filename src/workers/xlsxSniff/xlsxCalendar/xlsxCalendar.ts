type FormatKind = "general" | "calendar" | "datetime" | "clock" | "measure";

/** Classifies Excel number-format evidence for workbook preparation. */
export function classifyXlsxFormat(format: string | undefined): FormatKind {
  if (!format || /^general$/i.test(format)) {
    return "general";
  }
  const tokens = format
    .toLowerCase()
    .replace(/"[^"]*"|\\.|_.|\*./g, "")
    .replace(/\[(?![hms]+\])[^\]]*\]/g, "");
  const hasClock = /[hs]|am\/pm|a\/p/.test(tokens);
  const hasCalendar =
    /[yd]|m{3,}/.test(tokens) || (!hasClock && /m/.test(tokens));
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
