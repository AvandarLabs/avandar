import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

function _toCount(value: unknown): number | undefined {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return undefined;
}

/**
 * Parses the single aggregate row returned by `buildColumnCardinalitySql`
 * into a JSON-safe record from source column name to non-blank distinct count.
 *
 * Use alongside `buildColumnCardinalitySql` to inspect column cardinalities
 * without exposing SQL column alias indices to callers.
 */
export function parseColumnCardinalityRow(
  options: Readonly<{
    row: UnknownRow | undefined;
    columnNames: readonly string[];
  }>,
): Record<string, number> {
  const { row, columnNames } = options;
  const counts: Record<string, number> = {};
  if (!row) {
    return counts;
  }
  columnNames.forEach((columnName, index) => {
    const count = _toCount(row[`distinct_${index}`]);
    if (count !== undefined) {
      counts[columnName] = count;
    }
  });
  return counts;
}
