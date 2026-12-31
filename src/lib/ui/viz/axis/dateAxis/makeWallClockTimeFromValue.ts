import { isDate } from "@avandar/utils";
import { isLocalTimeText } from "@/lib/ui/viz/formatQueryResultDate/isLocalTimeText";

/** A date as a clock on the wall shows it, with no time zone attached. */
export type WallClockTime = {
  /** The same date and time in UTC, for formatting in the UTC zone. */
  utcDate: Date;

  /** Milliseconds since midnight. */
  msOfDay: number;
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function _toDate(value: unknown): Date | undefined {
  const date =
    typeof value === "number" || typeof value === "string"
      ? new Date(value)
      : value;
  return isDate(date) && !Number.isNaN(date.getTime()) ? date : undefined;
}

/**
 * The date and time a query-result value stores, as `formatQueryResultDate`
 * would show it, or `undefined` when the value is not a date. A chart's date
 * axis reads every value through this, so a viewer's time zone never moves a
 * label to another day.
 */
export function makeWallClockTimeFromValue(
  value: unknown,
): WallClockTime | undefined {
  const date = _toDate(value);
  if (date === undefined) {
    return undefined;
  }
  const utcMs = isLocalTimeText(value)
    ? Date.UTC(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        date.getHours(),
        date.getMinutes(),
        date.getSeconds(),
        date.getMilliseconds(),
      )
    : date.getTime();
  return {
    utcDate: new Date(utcMs),
    msOfDay: ((utcMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY,
  };
}
