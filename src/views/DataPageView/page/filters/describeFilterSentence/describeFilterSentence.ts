import { msg } from "@lingui/core/macro";
import { describeFilterTest } from "@/views/DataPageView/page/filters/describeFilterTest/describeFilterTest";
import { formatFilterDays } from "@/views/DataPageView/page/filters/formatFilterDays/formatFilterDays";
import type { I18n } from "@lingui/core";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";

/** A filter's choice as a sentence of its own, for example to be said aloud. */
export function describeFilterSentence({
  label,
  test,
  i18n,
}: Readonly<{
  label: string;
  test: FilterTest | undefined;
  i18n: I18n;
}>): string {
  if (!test || "in" in test) {
    const value = describeFilterTest({ test, i18n });
    return i18n._(msg`${label} is ${value}.`);
  }
  if ("contains" in test) {
    const text = test.contains;
    return i18n._(msg`${label} contains "${text}".`);
  }
  const { from, to } = formatFilterDays({ ...test, locale: i18n.locale });
  if (from && to) {
    return i18n._(msg`${label} is ${from} to ${to}.`);
  }
  return from ?
      i18n._(msg`${label} is from ${from}.`)
    : i18n._(msg`${label} is until ${to}.`);
}
