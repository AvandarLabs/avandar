import { msg } from "@lingui/core/macro";
import type { I18n } from "@lingui/core";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";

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
  // A filter's date is a calendar day, so no time zone may move it.
  const formatter = new Intl.DateTimeFormat(i18n.locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const [from, to] = [test.from, test.to].map((day) => {
    return day ? formatter.format(new Date(day)) : undefined;
  });
  if (from && to) {
    return i18n._(msg`${from} to ${to}`);
  }
  return from ? i18n._(msg`From ${from}`) : i18n._(msg`Until ${to}`);
}
