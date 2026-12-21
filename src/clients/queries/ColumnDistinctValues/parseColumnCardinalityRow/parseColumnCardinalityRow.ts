import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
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
 * into a map from `QueryColumn.Id` to non-blank distinct count.
 *
 * Use alongside `buildColumnCardinalitySql` to inspect column cardinalities
 * without exposing SQL column alias indices to callers.
 */
export function parseColumnCardinalityRow(
  options: Readonly<{
    row: UnknownRow | undefined;
    columnIds: readonly QueryColumn.Id[];
  }>,
): Map<QueryColumn.Id, number> {
  const { row, columnIds } = options;
  const counts = new Map<QueryColumn.Id, number>();
  if (!row) {
    return counts;
  }
  columnIds.forEach((columnId, index) => {
    const count = _toCount(row[`distinct_${index}`]);
    if (count !== undefined) {
      counts.set(columnId, count);
    }
  });
  return counts;
}
