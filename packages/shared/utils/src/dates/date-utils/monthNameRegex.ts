/** English month names for `MMM` / `MMMM` parsing (case-insensitive). */
export const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Month long names available to date utils callers. */
export const MONTH_LONG_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Month short regex source available to date utils callers. */
export function monthShortRegexSource(): string {
  return MONTH_SHORT_NAMES.join("|");
}

/** Month long regex source available to date utils callers. */
export function monthLongRegexSource(): string {
  return MONTH_LONG_NAMES.join("|");
}

/** Month short index available to date utils callers. */
export function monthShortIndex(name: string): number | undefined {
  const i = MONTH_SHORT_NAMES.findIndex((m) => {
    return m.toLowerCase() === name.toLowerCase();
  });
  return i === -1 ? undefined : i + 1;
}

/** Month long index available to date utils callers. */
export function monthLongIndex(name: string): number | undefined {
  const i = MONTH_LONG_NAMES.findIndex((m) => {
    return m.toLowerCase() === name.toLowerCase();
  });
  return i === -1 ? undefined : i + 1;
}
