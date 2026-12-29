const DATE_TIME_TEXT_REGEX = /\d[T ]\d{2}:\d{2}/;
const ZONE_DESIGNATOR_REGEX = /(?:Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Whether a query-result value is text with a time but no zone, such as
 * `2022-01-01 10:00:00`. JavaScript parses that text in the browser's zone,
 * so anything that shows it has to render it in the browser's zone too.
 */
export function isLocalTimeText(value: unknown): boolean {
  return (
    typeof value === "string" &&
    DATE_TIME_TEXT_REGEX.test(value) &&
    !ZONE_DESIGNATOR_REGEX.test(value.trim())
  );
}
