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

type Period = ReturnType<typeof getResultPeriodFromRows>;

/** The days a result covers, as words. */
function _useCoveredDays(period: Period): string | undefined {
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
  return !first || !last
    ? undefined
    : first === last
      ? first
      : t`${first} to ${last}`;
}

/** The filters that the days of a result do not already name. */
function _getNamedFilters({
  filters,
  periodField,
}: {
  filters: readonly AppliedFilter[];

  /** The field the named days were read from, when days are named. */
  periodField: ReturnType<typeof getPeriodField>;
}): AppliedFilter[] {
  // The period already says which days a date filter on its own field kept.
  const saidByPeriod = new Set(
    filters
      .filter(({ target, test }) => {
        return (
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
  return filters.filter(({ filterId }) => {
    return !saidByPeriod.has(filterId);
  });
}

/**
 * Shows above the ChartResult visualization which dates it covers and what it
 * is filtered to.
 */
export function ChartResultPeriod({
  period,
  periodField,
  filters = [],
}: Readonly<{
  period: Period;

  /** The dataset field the dates were read from, when that can be told. */
  periodField?: ReturnType<typeof getPeriodField>;

  /** The filters that narrowed the result. */
  filters?: readonly AppliedFilter[];
}>): ReactNode {
  const { i18n } = useLingui();
  const days = _useCoveredDays(period);
  const named = _getNamedFilters({
    filters,
    periodField: days ? periodField : undefined,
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
