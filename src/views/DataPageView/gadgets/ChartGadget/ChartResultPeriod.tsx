import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import {
  describeAppliedValues,
  formatValueList,
} from "@/views/DataPageView/page/filters/describeAppliedValues";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { getResultPeriodFromRows } from "./getResultPeriodFromRows/getResultPeriodFromRows";
import type { ReactNode } from "react";

/**
 * Shows above the ChartResult visualization which dates it covers and what it
 * is filtered to.
 */
export function ChartResultPeriod({
  period,
  filters = [],
}: Readonly<{
  period: ReturnType<typeof getResultPeriodFromRows>;

  /** The filters that narrowed the result. */
  filters?: readonly AppliedFilter[];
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
  // A period already says which days these are.
  const named = filters.filter(({ test }) => {
    return !days || !("from" in test || "to" in test);
  });
  const parts = [
    ...(days ? [days] : []),
    ...describeAppliedValues({ applied: named, i18n }).map(({ value }) => {
      return value;
    }),
  ];
  return parts.length > 0 ? (
    <Text fz={13} c="dimmed">
      {formatValueList(parts)}
    </Text>
  ) : null;
}
