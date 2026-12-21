import { FORMAT_TOKEN_ORDER as TOKEN_ORDER } from "@utils/dates/date-utils/formatPatternConstants.ts";
import { parseFormatSegments } from "@utils/dates/date-utils/parseFormatSegments.ts";
import {
  TOKEN_EMITTERS,
  type ZonedFieldBag,
} from "@utils/dates/formatDate/formatDateTokenEmitters.ts";
import { getDateTimeFormatter } from "@utils/dates/formatDate/getDateTimeFormatter.ts";
import {
  getDisplayLocale,
  PARSE_LOCALE,
} from "@utils/dates/formatDate/getDisplayLocale.ts";
import { isDate } from "@utils/guards/isDate/isDate.ts";
import type { FormatToken as Token } from "@utils/dates/date-utils/formatPatternConstants.ts";
import type { LiteralUnion } from "type-fest";

/** Public type for formattable timezone. */
export type FormattableTimezone = LiteralUnion<"local" | "UTC", string>;

/**
 * Parses `value` the same way `Date` does for numbers, strings, `Date`, and
 * objects with numeric `valueOf` (e.g. Dayjs). Rejects booleans and plain
 * objects that do not coerce to a valid time.
 */
function _coerceToDate(value: unknown): Date | undefined {
  if (
    typeof value === "boolean" ||
    typeof value === "symbol" ||
    typeof value === "function"
  ) {
    return undefined;
  }
  if (typeof value === "bigint") {
    return undefined;
  }
  if (typeof value === "number" || typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  if (isDate(value)) {
    return value;
  }
  if (typeof value === "object" && value !== null) {
    const date = new Date(value as never);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
  return undefined;
}

function getIntlTimeZone(
  zone: FormattableTimezone | null | undefined,
): string | undefined {
  if (!zone) {
    return "UTC";
  }
  if (zone === "local") {
    return undefined;
  }
  return zone;
}

type FormatLocalizedPartOptions = {
  date: Date;
  displayLocale: string;
  intlTimeZone: string | undefined;
  shapeKey: string;
  fields: Intl.DateTimeFormatOptions;
  partType: Intl.DateTimeFormatPart["type"];
};

function _formatLocalizedPart({
  date,
  displayLocale,
  intlTimeZone,
  shapeKey,
  fields,
  partType,
}: Readonly<FormatLocalizedPartOptions>): string {
  const parts = getDateTimeFormatter({
    locale: displayLocale,
    intlTimeZone,
    shapeKey,
    fields,
  }).formatToParts(date);
  return _part({ parts, type: partType });
}

const WALL_CLOCK_FIELDS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  hour: "numeric",
  hour12: false,
  minute: "numeric",
  month: "numeric",
  second: "numeric",
  year: "numeric",
};

/** The `Intl` read behind each localized calendar name in a zoned field bag. */
type CalendarNameRead = {
  shapeKey: string;
  fields: Intl.DateTimeFormatOptions;
  partType: Intl.DateTimeFormatPart["type"];
};

const CALENDAR_NAME_READS = {
  monthLong: {
    shapeKey: "month-long",
    fields: { month: "long" },
    partType: "month",
  },
  monthShort: {
    shapeKey: "month-short",
    fields: { month: "short" },
    partType: "month",
  },
  weekdayLong: {
    shapeKey: "weekday-long",
    fields: { weekday: "long" },
    partType: "weekday",
  },
  weekdayShort: {
    shapeKey: "weekday-short",
    fields: { weekday: "short" },
    partType: "weekday",
  },
} satisfies Record<string, CalendarNameRead>;

function _getLocalizedCalendarNames({
  date,
  intlTimeZone,
  displayLocale,
}: {
  date: Date;
  intlTimeZone: string | undefined;
  displayLocale: string;
}): {
  monthLong: string;
  monthShort: string;
  weekdayLong: string;
  weekdayShort: string;
} {
  const readName = (read: CalendarNameRead): string => {
    return _formatLocalizedPart({ date, displayLocale, intlTimeZone, ...read });
  };
  return {
    monthLong: readName(CALENDAR_NAME_READS.monthLong),
    monthShort: readName(CALENDAR_NAME_READS.monthShort),
    weekdayLong: readName(CALENDAR_NAME_READS.weekdayLong),
    weekdayShort: readName(CALENDAR_NAME_READS.weekdayShort),
  };
}

function _buildZonedFieldBag({
  date,
  intlTimeZone,
  displayLocale,
}: {
  date: Date;
  intlTimeZone: string | undefined;
  displayLocale: string;
}): ZonedFieldBag {
  const wall = getDateTimeFormatter({
    locale: PARSE_LOCALE,
    intlTimeZone,
    shapeKey: "wall",
    fields: WALL_CLOCK_FIELDS,
  }).formatToParts(date);
  const year = Number(_part({ parts: wall, type: "year" }));
  const month = Number(_part({ parts: wall, type: "month" }));
  const dayOfMonth = Number(_part({ parts: wall, type: "day" }));
  const wall12 = getDateTimeFormatter({
    locale: PARSE_LOCALE,
    intlTimeZone,
    shapeKey: "wall12",
    fields: { hour: "numeric", hour12: true },
  }).formatToParts(date);
  const dayPeriodUpper =
    (_part({ parts: wall12, type: "dayPeriod" }) ?? "").toUpperCase() === "PM"
      ? "PM"
      : "AM";
  return {
    ..._getLocalizedCalendarNames({ date, intlTimeZone, displayLocale }),
    dayOfMonth,
    dayPeriodLower: dayPeriodUpper === "PM" ? "pm" : "am",
    dayPeriodUpper,
    hour12: Number(_part({ parts: wall12, type: "hour" })),
    hour24: Number(_part({ parts: wall, type: "hour" })),
    millisecond: _millisecondRemainder(date),
    minute: Number(_part({ parts: wall, type: "minute" })),
    month,
    offsetIso: getOffsetIso({ date, intlTimeZone }),
    second: Number(_part({ parts: wall, type: "second" })),
    weekdayIndex: new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay(),
    year,
  };
}

function _part({
  parts,
  type,
}: {
  parts: Intl.DateTimeFormatPart[];
  type: Intl.DateTimeFormatPart["type"];
}): string {
  return (
    parts.find((p) => {
      return p.type === type;
    })?.value ?? ""
  );
}

function _millisecondRemainder(date: Date): number {
  const ms = date.getTime() % 1000;
  return ms < 0 ? ms + 1000 : ms;
}

function getOffsetIso({
  date,
  intlTimeZone,
}: {
  date: Date;
  intlTimeZone: string | undefined;
}): string {
  const formatter = getDateTimeFormatter({
    locale: PARSE_LOCALE,
    intlTimeZone,
    shapeKey: "offset",
    fields: { timeZoneName: "longOffset" },
  });
  const raw = formatter.formatToParts(date).find((p) => {
    return p.type === "timeZoneName";
  })?.value;
  return gmtOffsetLabelToIsoOffset(raw);
}

function gmtOffsetLabelToIsoOffset(value: string | undefined): string {
  if (value === undefined || value === "GMT" || value === "UTC") {
    return "+00:00";
  }
  const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(value);
  if (match) {
    const sign = match[1];
    const hours = (match[2] ?? "").padStart(2, "0");
    const minutes = (match[3] ?? "00").padStart(2, "0");
    return `${sign === "-" ? "-" : "+"}${hours}:${minutes}`;
  }
  return "+00:00";
}

const TOKEN_REGEX = new RegExp(TOKEN_ORDER.join("|"), "g");

function _renderFormat({
  expandedFormat,
  bag,
}: {
  expandedFormat: string;
  bag: ZonedFieldBag;
}): string {
  const msPadded = String(bag.millisecond).padStart(3, "0");
  return expandedFormat.replace(TOKEN_REGEX, (token) => {
    return TOKEN_EMITTERS[token as Token](bag, msPadded);
  });
}

/**
 * For values that parse into a valid date (determined by `new Date(value)`), we
 * return the date formatted according to the passed `format`. Otherwise, we
 * return `String(value)`.
 *
 * **Format string (moment / dayjs-style):**
 *
 * - **Tokens** (e.g. `YYYY`, `MM`, `HH`, `mm`) are replaced with calendar
 *   fields. See the implementation for the full token list.
 * - **Literal text** that could be mistaken for tokens must be wrapped in
 *   **square brackets** `[` `]`. Example: `MM DD [at] HH:mm` prints the word
 *   `at`; without brackets, `a` is parsed as the `a` (am/pm) token.
 * - **Punctuation and symbols** (`:`, `-`, `/`, `.`, commas, spaces, etc.)
 *   are copied as-is and do not need brackets.
 * - **`L` macros** (`L`, `LL`, …) expand only in unbracketed runs; inside
 *   `[...]`, `L` is literal.
 * - An **unclosed** `[` treats the rest of the pattern as literal text.
 *
 * @param value The value to format.
 * @param options The options to use.
 * @param options.format The format to use. Defaults to ISO 8601.
 * @param options.zone The timezone to use. Defaults to "local", meaning that
 * the local timezone will be used. Otherwise, any valid timezone string can be
 * passed, such as "UTC" or "America/New_York".
 * @param options.locale The locale used for month and weekday *names* (`MMM`,
 * `MMMM`, `ddd`, `dddd`). Defaults to the reader's own locale: the browser's
 * `navigator.language`, or the host default in a Node process, falling back to
 * `en-US`. Pass this only to override that deliberately; normally leaving it
 * unset is what makes a date read correctly for whoever is looking at it.
 *
 * Numeric tokens are unaffected: `YYYY`, `MM`, `DD`, `HH`, `mm`, `ss` and the
 * `Z` offset always render in Latin digits and a fixed offset shape, so a
 * formatted value stays machine-parseable in every locale.
 * @returns The formatted date.
 */
export function formatDate(
  value: unknown,
  {
    zone = "local",
    format = "YYYY-MM-DDTHH:mm:ssZ",
    locale,
  }: {
    zone?: FormattableTimezone;
    format?: string;
    locale?: string;
  } = {},
): string {
  if (value === null || value === undefined) {
    return "";
  }

  const date = _coerceToDate(value);
  if (date === undefined) {
    return String(value);
  }

  const intlTimeZone = getIntlTimeZone(zone);
  const bag = _buildZonedFieldBag({
    date,
    intlTimeZone,
    displayLocale: getDisplayLocale(locale),
  });
  return parseFormatSegments(format)
    .map((segment) => {
      if (segment.kind === "literal") {
        return segment.text;
      }
      return _renderFormat({ expandedFormat: segment.text, bag });
    })
    .join("");
}
