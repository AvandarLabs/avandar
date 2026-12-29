/**
 * Builds a Recharts `XAxis` `dataKey` accessor that preserves strings, finite
 * numbers (such as timestamps), and `Date` values, maps `null`/`undefined` to
 * `""`, and stringifies unsupported values (such as booleans and bigints) so
 * Recharts never drops category slots or shifts tick indices.
 */
export function makeCategoryAxisDataKeyFromKey(
  xAxisKey: string,
): (row: Readonly<Record<string, unknown>>) => string | number | Date {
  return (row) => {
    const value = row[xAxisKey];
    if (value === null || value === undefined) {
      return "";
    }
    if (
      typeof value === "string" ||
      (typeof value === "number" && Number.isFinite(value)) ||
      value instanceof Date
    ) {
      return value;
    }
    return String(value);
  };
}
