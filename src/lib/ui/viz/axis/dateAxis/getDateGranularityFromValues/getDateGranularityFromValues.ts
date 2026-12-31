import { isDefined } from "@avandar/utils";
import { makeWallClockTimeFromValue } from "@/lib/ui/viz/axis/dateAxis/makeWallClockTimeFromValue";

/** The most detail a set of dates carries, from least to most. */
export type DateGranularity = "year" | "month" | "day" | "time";

/**
 * How much detail a chart's date labels need, judged from the dates
 * themselves: dates that all fall on January 1 are years, dates that all fall
 * on the first of a month are months, and so on. Values that are not dates
 * are ignored, and the result is undefined when none is.
 */
export function getDateGranularityFromValues(
  values: readonly unknown[],
): DateGranularity | undefined {
  const times = values.map(makeWallClockTimeFromValue).filter(isDefined);
  if (times.length === 0) {
    return undefined;
  }
  const hasTime = times.some(({ msOfDay }) => {
    return msOfDay !== 0;
  });
  if (hasTime) {
    return "time";
  }
  const hasMidMonthDay = times.some(({ utcDate }) => {
    return utcDate.getUTCDate() !== 1;
  });
  if (hasMidMonthDay) {
    return "day";
  }
  const hasMidYearMonth = times.some(({ utcDate }) => {
    return utcDate.getUTCMonth() !== 0;
  });
  return hasMidYearMonth ? "month" : "year";
}
