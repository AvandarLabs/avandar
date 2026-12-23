import {
  normalizeSqlForSubquery,
  quoteSqlIdentifier,
  quoteSqlLiteral,
} from "@avandar/utils/sql";
import { match } from "ts-pattern";
import { buildTrimmedTextSql } from "@/lib/sql/buildTrimmedTextSql/buildTrimmedTextSql";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { ColumnDistinctValuesRelation } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

function _escapeLikePattern(search: string): string {
  return search
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

function _buildFromClause(relation: ColumnDistinctValuesRelation): string {
  if (relation.type === "table") {
    return quoteSqlIdentifier(relation.tableName);
  }
  return `(${normalizeSqlForSubquery(relation.sourceSql)}) AS "_ava_distinct_source"`;
}

function _buildValueProjection(
  options: Readonly<{ quotedCol: string; dataType: AvaDataType.T }>,
): { valueExpr: string; nonEmptyPredicate: string } {
  const { quotedCol, dataType } = options;
  return match(dataType)
    .with("varchar", () => {
      const trimmedExpr = buildTrimmedTextSql(quotedCol);
      return {
        valueExpr: trimmedExpr,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL AND ${trimmedExpr} <> ''`,
      };
    })
    .with("bigint", () => {
      return {
        valueExpr: `CAST(${quotedCol} AS VARCHAR)`,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .with("double", "boolean", () => {
      return {
        valueExpr: quotedCol,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .with("date", "time", "timestamp", () => {
      return {
        valueExpr: `CAST(${quotedCol} AS VARCHAR)`,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .exhaustive();
}

/**
 * Builds a DuckDB query returning the top distinct non-null values and row
 * counts for one column, plus `total_distinct_count` via a window function.
 *
 * Reusable across any `QueryDataSource` consumer, such as categorical map
 * classification or filter value pickers.
 */
export function buildColumnDistinctValuesSql(
  options: Readonly<{
    relation: ColumnDistinctValuesRelation;
    dataType: AvaDataType.T;
    limit: number;
    search?: string;
  }>,
): string {
  const { relation, dataType, limit, search } = options;
  const quotedCol = quoteSqlIdentifier(relation.columnName);
  const { valueExpr, nonEmptyPredicate } = _buildValueProjection({
    quotedCol,
    dataType,
  });
  const clampedLimit = Math.max(1, Math.floor(limit));
  const searchClause =
    search !== undefined && search.length > 0
      ? ` AND lower(CAST(${valueExpr} AS VARCHAR)) LIKE lower(${quoteSqlLiteral(`%${_escapeLikePattern(search)}%`)}) ESCAPE '\\'`
      : "";

  return [
    "WITH grouped AS (",
    "  SELECT",
    `    ${valueExpr} AS "value",`,
    '    count(*) AS "row_count"',
    `  FROM ${_buildFromClause(relation)}`,
    `  WHERE ${nonEmptyPredicate}${searchClause}`,
    "  GROUP BY 1",
    ")",
    "SELECT",
    '  "value",',
    '  "row_count",',
    '  count(*) OVER () AS "total_distinct_count"',
    "FROM grouped",
    'ORDER BY "row_count" DESC, CAST("value" AS VARCHAR) ASC',
    `LIMIT ${clampedLimit}`,
  ].join("\n");
}
