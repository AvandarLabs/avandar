import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

function _toFiniteNumber(value: unknown): number {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  return 0;
}

/**
 * Parses rows returned by `buildColumnDistinctValuesSql` into normalized
 * `{ value, count }` entries plus their totals and `hasMore`.
 *
 * Use after executing a distinct-values query for categorical pickers or
 * filter value menus.
 */
export function parseColumnDistinctValuesRows(
  rows: readonly UnknownRow[],
): ColumnDistinctValuesResult {
  if (rows.length === 0) {
    return {
      values: [],
      totalDistinctCount: 0,
      totalRowCount: 0,
      hasMore: false,
    };
  }
  const values = rows.map((row) => {
    return {
      value: String(row.value ?? "").trim(),
      count: _toFiniteNumber(row.row_count),
    };
  });
  const totalDistinctCount = _toFiniteNumber(rows[0]?.total_distinct_count);
  return {
    values,
    totalDistinctCount,
    totalRowCount: _toFiniteNumber(rows[0]?.total_row_count),
    hasMore: totalDistinctCount > values.length,
  };
}
