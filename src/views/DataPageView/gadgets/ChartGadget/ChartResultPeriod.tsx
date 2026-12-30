import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import type { getResultPeriodFromRows } from "./getResultPeriodFromRows/getResultPeriodFromRows";
import type { ReactNode } from "react";

/** Shows the date span above the ChartResult visualization. */
export function ChartResultPeriod({
  period,
}: Readonly<{
  period: ReturnType<typeof getResultPeriodFromRows>;
}>): ReactNode {
  const { i18n } = useLingui();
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
  return first && last ? (
    <Text fz={13} c="dimmed">
      {first === last ? (
        first
      ) : (
        <Trans>
          {first} to {last}
        </Trans>
      )}
    </Text>
  ) : null;
}
