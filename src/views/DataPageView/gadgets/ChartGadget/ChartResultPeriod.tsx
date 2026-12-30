import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import type { getResultPeriod } from "./getResultPeriod/getResultPeriod";
import type { ReactNode } from "react";

/** Shows the date span above the ChartResult visualization. */
export function ChartResultPeriod({
  period,
}: Readonly<{
  period: ReturnType<typeof getResultPeriod>;
}>): ReactNode {
  const { i18n } = useLingui();
  const formatter = new Intl.DateTimeFormat(i18n.locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const first =
    period &&
    formatter.format(
      new Date(
        `${formatQueryResultDate(period.first, { format: "YYYY-MM-DD" })}T00:00:00Z`,
      ),
    );
  const last =
    period &&
    formatter.format(
      new Date(
        `${formatQueryResultDate(period.last, { format: "YYYY-MM-DD" })}T00:00:00Z`,
      ),
    );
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
