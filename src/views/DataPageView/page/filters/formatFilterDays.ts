/**
 * The first and last day of a range filter as a person reads them, for example
 * on a chip or in a spoken sentence. An end left open stays undefined.
 */
export function formatFilterDays({
  from,
  to,
  locale,
}: Readonly<{ from?: string; to?: string; locale: string }>): {
  from: string | undefined;
  to: string | undefined;
} {
  // A filter's date is a calendar day, so no time zone may move it.
  const formatter = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const format = (day: string | undefined) => {
    return day ? formatter.format(new Date(day)) : undefined;
  };
  return { from: format(from), to: format(to) };
}
