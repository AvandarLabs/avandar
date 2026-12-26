import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MAX_CARDINALITY_COLUMNS } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";

/**
 * Deduplicates by source column name, sorts alphabetically, and caps at
 * `MAX_CARDINALITY_COLUMNS`. The cardinality query and its cache key both use
 * it, so reordered columns read the same cache entry.
 */
export function sortUniqueCardinalityColumns(
  columns: readonly QueryColumn.T[],
): QueryColumn.T[] {
  const bySourceName = new Map<string, QueryColumn.T>();
  columns.forEach((column) => {
    const sourceName = QueryColumn.getSourceColumnName(column);
    if (!bySourceName.has(sourceName)) {
      bySourceName.set(sourceName, column);
    }
  });
  return [...bySourceName.entries()]
    .sort(([nameA], [nameB]) => {
      return nameA.localeCompare(nameB);
    })
    .slice(0, MAX_CARDINALITY_COLUMNS)
    .map(([, column]) => {
      return column;
    });
}
