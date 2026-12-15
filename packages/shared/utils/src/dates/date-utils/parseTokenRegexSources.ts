import {
  monthLongRegexSource,
  monthShortRegexSource,
} from "@utils/dates/date-utils/monthNameRegex.ts";
import {
  weekdayLongRegexSource,
  weekdayShortRegexSource,
} from "@utils/dates/date-utils/weekdayNameRegex.ts";
import type { FormatToken } from "@utils/dates/date-utils/formatPatternConstants.ts";

/** The regex source each format token matches in a pattern being parsed. */
export const TOKEN_REGEX_SOURCES: Record<FormatToken, string | (() => string)> =
  {
    YYYY: "(\\d{4})",
    YY: "(\\d{2})",
    MM: "(\\d{1,2})",
    M: "(\\d{1,2})",
    DD: "(\\d{1,2})",
    D: "(\\d{1,2})",
    HH: "(\\d{1,2})",
    H: "(\\d{1,2})",
    hh: "(\\d{1,2})",
    h: "(\\d{1,2})",
    mm: "(\\d{1,2})",
    m: "(\\d{1,2})",
    ss: "(\\d{1,2})",
    s: "(\\d{1,2})",
    SSS: "(\\d{3})",
    SS: "(\\d{2})",
    S: "(\\d)",
    A: "(AM|PM)",
    a: "(am|pm|AM|PM)",
    MMM: () => {
      return `(${monthShortRegexSource()})`;
    },
    MMMM: () => {
      return `(${monthLongRegexSource()})`;
    },
    Z: "(Z|GMT|UTC|[+-]\\d{2}:?\\d{2})",
    d: "([0-6])",
    dd: "(\\d{1,2})",
    ddd: () => {
      return `(${weekdayShortRegexSource()})`;
    },
    dddd: () => {
      return `(${weekdayLongRegexSource()})`;
    },
  };
