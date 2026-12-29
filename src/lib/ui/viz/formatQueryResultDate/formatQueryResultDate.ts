import { formatDate } from "@avandar/utils";
import { QUERY_RESULT_TIMEZONE } from "@/lib/ui/viz/ChartConstants";
import { isLocalTimeText } from "@/lib/ui/viz/formatQueryResultDate/isLocalTimeText";
import type { FormattableTimezone } from "@avandar/utils";

/**
 * Formats a date or timestamp from a query result so it shows the value that
 * is stored, whatever the viewer's time zone.
 *
 * Values render in `QUERY_RESULT_TIMEZONE` unless `timezone` is given.
 */
export function formatQueryResultDate(
  value: unknown,
  options: Readonly<{ format: string; timezone?: FormattableTimezone }>,
): string {
  const { format, timezone = QUERY_RESULT_TIMEZONE } = options;
  return formatDate(value, {
    format,
    zone: isLocalTimeText(value) ? "local" : timezone,
  });
}
