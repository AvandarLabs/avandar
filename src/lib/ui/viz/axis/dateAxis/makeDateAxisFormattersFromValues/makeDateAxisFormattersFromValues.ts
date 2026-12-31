import { isDefined, prop } from "@avandar/utils";
import { getDateGranularityFromValues } from "@/lib/ui/viz/axis/dateAxis/getDateGranularityFromValues/getDateGranularityFromValues";
import { makeWallClockTimeFromValue } from "@/lib/ui/viz/axis/dateAxis/makeWallClockTimeFromValue";
import type { DateGranularity } from "@/lib/ui/viz/axis/dateAxis/getDateGranularityFromValues/getDateGranularityFromValues";

const MS_PER_MINUTE = 60 * 1000;

const DAY_FIELDS: Intl.DateTimeFormatOptions = {
  day: "numeric",
  month: "short",
};
const TIME_FIELDS: Intl.DateTimeFormatOptions = {
  ...DAY_FIELDS,
  hour: "numeric",
  minute: "2-digit",
};
const YEAR_FIELD: Intl.DateTimeFormatOptions = { year: "numeric" };

const TICK_FIELDS: Record<DateGranularity, Intl.DateTimeFormatOptions> = {
  year: YEAR_FIELD,
  month: { month: "short", ...YEAR_FIELD },
  day: DAY_FIELDS,
  time: TIME_FIELDS,
};

/** Labels for one date axis. Each one takes a raw value from the data. */
export type DateAxisFormatters = {
  /** Labels a tick with the least text that identifies its date. */
  formatTick: (value: unknown) => string;

  /** Labels a tooltip with the full date, its year, and any time. */
  formatTooltip: (value: unknown) => string;
};

function _makeFormatter({
  locale,
  fields,
}: Readonly<{
  locale: string;
  fields: Intl.DateTimeFormatOptions;
}>): (value: unknown) => string {
  const formatter = new Intl.DateTimeFormat(locale, {
    ...fields,
    timeZone: "UTC",
  });
  return (value) => {
    const time = makeWallClockTimeFromValue(value);
    return time === undefined
      ? String(value ?? "")
      : formatter.format(time.utcDate);
  };
}

function _countDistinct(values: readonly number[]): number {
  return new Set(values).size;
}

function _makeFullDateFields(
  granularity: DateGranularity,
): Intl.DateTimeFormatOptions {
  return {
    ...(granularity === "time" ? TIME_FIELDS : DAY_FIELDS),
    ...YEAR_FIELD,
  };
}

function _makeTickFields({
  granularity,
  utcDates,
}: Readonly<{
  granularity: DateGranularity;
  utcDates: readonly Date[];
}>): Intl.DateTimeFormatOptions {
  const dateCount = _countDistinct(utcDates.map(Number));
  const yearCount = _countDistinct(
    utcDates.map((date) => {
      return date.getUTCFullYear();
    }),
  );
  // One date cannot show whether the data is by day, month, or year.
  return dateCount === 1
    ? _makeFullDateFields(granularity)
    : {
        ...TICK_FIELDS[granularity],
        ...(yearCount > 1 ? YEAR_FIELD : {}),
      };
}

/**
 * Makes the tick and tooltip labels for a chart's date axis, in the given
 * locale and at the detail the dates have. Undefined when no value is a date,
 * so the axis can show the values as plain text.
 *
 * Use it with every X value the chart draws, because the detail and whether
 * the year is needed depend on all of them.
 */
export function makeDateAxisFormattersFromValues({
  values,
  locale,
}: Readonly<{
  values: readonly unknown[];
  locale: string;
}>): DateAxisFormatters | undefined {
  const granularity = getDateGranularityFromValues(values);
  if (granularity === undefined) {
    return undefined;
  }
  const times = values.map(makeWallClockTimeFromValue).filter(isDefined);
  const hasSeconds = times.some(({ msOfDay }) => {
    return msOfDay % MS_PER_MINUTE !== 0;
  });

  return {
    formatTick: _makeFormatter({
      locale,
      fields: _makeTickFields({
        granularity,
        utcDates: times.map(prop("utcDate")),
      }),
    }),
    formatTooltip: _makeFormatter({
      locale,
      fields: {
        ..._makeFullDateFields(granularity),
        ...(hasSeconds ? { second: "2-digit" } : {}),
      },
    }),
  };
}
