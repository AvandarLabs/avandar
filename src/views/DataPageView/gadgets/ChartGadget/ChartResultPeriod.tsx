import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import { formatValueList } from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import type { getResultPeriodFromRows } from "./getResultPeriodFromRows/getResultPeriodFromRows";
import type { ReactNode } from "react";

/**
 * Shows above the ChartResult visualization which dates it covers and what it
 * is filtered to.
 */
export function ChartResultPeriod({
  period,
  values,
}: Readonly<{
  period: ReturnType<typeof getResultPeriodFromRows>;

  /** What each filter in use keeps. */
  values: readonly string[];
}>): ReactNode {
  const { t, i18n } = useLingui();
  const formatter = new Intl.DateTimeFormat(i18n.locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const format = (value: string) => {
    const date = new Date(
      `${formatQueryResultDate(value, { format: "YYYY-MM-DD" })}T00:00:00Z`,
    );
    return Number.isFinite(date.getTime()) ? formatter.format(date) : undefined;
  };
  const first = period && format(period.first);
  const last = period && format(period.last);
  const days =
    !first || !last
      ? undefined
      : first === last
        ? first
        : t`${first} to ${last}`;
  const parts = [...(days ? [days] : []), ...values];
  return parts.length > 0 ? (
    <Text fz={13} c="dimmed">
      {formatValueList({ values: parts, locale: i18n.locale })}
    </Text>
  ) : null;
}
