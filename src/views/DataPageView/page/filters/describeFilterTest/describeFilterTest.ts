import { msg } from "@lingui/core/macro";
import type { I18n } from "@lingui/core";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";

/** The first and last day of a range, as a person reads them. */
function _formatDays({
  from,
  to,
  locale,
}: Readonly<{
  from?: string;
  to?: string;
  locale: string;
}>): [from: string | undefined, to: string | undefined] {
  // A filter's date is a calendar day, so no time zone may move it.
  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const format = (day: string | undefined) => {
    return day ? formatter.format(new Date(day)) : undefined;
  };
  return [format(from), format(to)];
}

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
  const [from, to] = _formatDays({ ...test, locale: i18n.locale });
  if (from && to) {
    return i18n._(msg`${from} to ${to}`);
  }
  return from ? i18n._(msg`From ${from}`) : i18n._(msg`Until ${to}`);
}

/** A filter's choice as a sentence of its own, to be said aloud. */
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
  const [from, to] = _formatDays({ ...test, locale: i18n.locale });
  if (from && to) {
    return i18n._(msg`${label} is ${from} to ${to}.`);
  }
  return from ?
      i18n._(msg`${label} is from ${from}.`)
    : i18n._(msg`${label} is until ${to}.`);
}
