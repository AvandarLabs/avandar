/** English weekday names for `ddd` / `dddd` parsing (case-insensitive). */
export const WEEKDAY_SHORT_NAMES = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
] as const;

/** Weekday long names available to date utils callers. */
export const WEEKDAY_LONG_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Weekday short regex source available to date utils callers. */
export function weekdayShortRegexSource(): string {
  return WEEKDAY_SHORT_NAMES.join("|");
}

/** Weekday long regex source available to date utils callers. */
export function weekdayLongRegexSource(): string {
  return WEEKDAY_LONG_NAMES.join("|");
}
