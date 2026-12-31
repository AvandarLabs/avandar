import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest/describeFilterTest";
import type { I18n } from "@lingui/core";
import type { AppliedFilter } from "$/models/DataPage/filters/AppliedFilter.types";

/**
 * What each filter a block follows keeps, once per filter, for example to name
 * what the block's numbers are of.
 */
export function describeAppliedValues({
  applied,
  i18n,
}: Readonly<{
  applied: readonly AppliedFilter[];
  i18n: I18n;
}>): Array<{ filterId: string; label: string; value: string }> {
  const byFilter = new Map(
    applied.map((filter) => {
      return [filter.filterId, filter];
    }),
  );
  return [...byFilter.values()].map(({ filterId, label, test }) => {
    return { filterId, label, value: describeFilterTest({ test, i18n }) };
  });
}

/** Values side by side, as the reader's language lists them. */
export function formatValueList({
  values,
  locale,
}: Readonly<{ values: readonly string[]; locale: string }>): string {
  return new Intl.ListFormat(locale, {
    type: "unit",
    style: "short",
  }).format(values);
}
