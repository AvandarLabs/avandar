import { useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { formatQueryResultDate } from "@/lib/ui/viz/formatQueryResultDate/formatQueryResultDate";
import {
  describeAppliedValues,
  formatValueList,
} from "@/views/DataPageView/page/filters/describeAppliedValues/describeAppliedValues";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";
import type { getPeriodField } from "../getPeriodField/getPeriodField";
import type { getResultPeriodFromRows } from "../getResultPeriodFromRows/getResultPeriodFromRows";
import type { ReactNode } from "react";

/**
 * Shows above the ChartResult visualization which dates it covers and what it
 * is filtered to.
 */
export function ChartResultPeriod({
  period,
  periodField,
  filters = [],
}: Readonly<{
  period: ReturnType<typeof getResultPeriodFromRows>;

  /** The dataset field the dates were read from, when that can be told. */
  periodField?: ReturnType<typeof getPeriodField>;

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
  // The period already says which days a date filter on its own field kept.
  const saidByPeriod = new Set(
    filters
      .filter(({ target, test }) => {
        return (
          !!days &&
          ("from" in test || "to" in test) &&
          "columnName" in target &&
          target.datasetId === periodField?.datasetId &&
          target.columnName === periodField.columnName
        );
      })
      .map(({ filterId }) => {
        return filterId;
      }),
  );
  const named = filters.filter(({ filterId }) => {
    return !saidByPeriod.has(filterId);
  });
  const parts = [
    ...(days ? [days] : []),
    ...describeAppliedValues({
      applied: named,
      i18n,
      isBesidePeriod: !!days,
    }).map(({ value }) => {
      return value;
    }),
  ];
  return parts.length > 0 ? (
    <Text fz={13} c="dimmed">
      {formatValueList(parts)}
    </Text>
  ) : null;
}
