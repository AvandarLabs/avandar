import {
  normalizeSqlForSubquery,
  quoteSqlIdentifier,
} from "@avandar/utils/sql";
import { buildTrimmedTextSql } from "@/lib/sql/buildTrimmedTextSql/buildTrimmedTextSql";
import type { ColumnCardinalityRelation } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

/** Maximum number of columns projected in a single cardinality query. */
export const MAX_CARDINALITY_COLUMNS = 50;

function _buildFromClause(relation: ColumnCardinalityRelation): string {
  if (relation.type === "table") {
    return quoteSqlIdentifier(relation.tableName);
  }
  return `(${normalizeSqlForSubquery(relation.sourceSql)}) AS "_ava_cardinality_source"`;
}

/**
 * Builds a single DuckDB query computing non-null, non-blank distinct counts
 * for up to `MAX_CARDINALITY_COLUMNS` columns.
 *
 * Use to rank candidate columns by cardinality, for example when choosing a
 * default categorical column in the map classification editor.
 */
export function buildColumnCardinalitySql(
  options: Readonly<{
    relation: ColumnCardinalityRelation;
    columns: ReadonlyArray<{ index: number; columnName: string }>;
  }>,
): string {
  const cappedColumns = options.columns.slice(0, MAX_CARDINALITY_COLUMNS);
  const projections = cappedColumns.map((column) => {
    const quotedCol = quoteSqlIdentifier(column.columnName);
    const trimmedText = buildTrimmedTextSql(`CAST(${quotedCol} AS VARCHAR)`);
    return `  count(DISTINCT NULLIF(${trimmedText}, '')) AS "distinct_${column.index}"`;
  });

  return [
    "SELECT",
    projections.join(",\n"),
    `FROM ${_buildFromClause(options.relation)}`,
  ].join("\n");
}
