import { msg } from "@lingui/core/macro";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest";
import type {
  AppliedFilter,
  FilterTest,
} from "$/models/DataPage/filters/AppliedFilter.types";
import type { I18n } from "@lingui/core";

/** Whether a choice is a value or two, which reads well without a name. */
export function isFewValues(test: Readonly<FilterTest>): boolean {
  return "in" in test && test.in.length <= 2;
}

/**
 * Whether what a choice reads as needs its filter's name, as "3 chosen" or
 * "From May 1" do, and a range of days next to another range.
 */
function _needsName({
  test,
  isBesidePeriod,
}: {
  test: Readonly<FilterTest>;
  isBesidePeriod: boolean;
}): boolean {
  if ("in" in test) {
    return !isFewValues(test);
  }
  return (
    "contains" in test ||
    isBesidePeriod ||
    test.from === undefined ||
    test.to === undefined
  );
}

/**
 * What each filter a block follows keeps, once per filter, for example to name
 * what the block's numbers are of.
 */
export function describeAppliedValues({
  applied,
  i18n,
  isBesidePeriod = false,
}: Readonly<{
  applied: readonly AppliedFilter[];
  i18n: I18n;
  /** True where a period of dates is listed with these. */
  isBesidePeriod?: boolean;
}>): Array<{
  filterId: string;
  label: string;
  test: FilterTest;
  value: string;
}> {
  const byFilter = new Map(
    applied.map((filter) => {
      return [filter.filterId, filter];
    }),
  );
  return [...byFilter.values()].map(({ filterId, label, test }) => {
    const described = describeFilterTest({ test, i18n });
    const value = _needsName({ test, isBesidePeriod })
      ? i18n._(msg`${label}: ${described}`)
      : described;
    return { filterId, label, test, value };
  });
}

/**
 * Values side by side. The separator is the same in every language, since some
 * list formats join these with nothing.
 */
export function formatValueList(values: readonly string[]): string {
  return values.join(", ");
}
