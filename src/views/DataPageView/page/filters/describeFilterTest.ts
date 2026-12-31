import { msg } from "@lingui/core/macro";
import { formatFilterDays } from "@/views/DataPageView/page/filters/formatFilterDays";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { I18n } from "@lingui/core";

/**
 * What a filter keeps, in the words a person reads, for example on its chip.
 * No choice reads "All".
 */
export function describeFilterTest({
  test,
  i18n,
}: Readonly<{ test: FilterTest | undefined; i18n: I18n }>): string {
  if (!test) {
    return i18n._(msg`All`);
  }
  if ("in" in test) {
    const [first, second] = test.in;
    const count = test.in.length;
    if (count > 2) {
      return i18n._(msg`${count} chosen`);
    }
    return second === undefined ? (first ?? "") : `${first}, ${second}`;
  }
  if ("contains" in test) {
    const text = test.contains;
    return i18n._(msg`contains "${text}"`);
  }
  const { from, to: end } = formatFilterDays({ ...test, locale: i18n.locale });
  if (from && end) {
    const to = end;
    return i18n._(msg`${from} to ${to}`);
  }
  const to = end!;
  return from ? i18n._(msg`From ${from}`) : i18n._(msg`Until ${to}`);
}
