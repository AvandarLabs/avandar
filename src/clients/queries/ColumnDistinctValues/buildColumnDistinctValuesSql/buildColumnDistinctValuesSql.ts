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

type ValueProjection = {
  valueExpr: string;
  /** DuckDB type of `valueExpr`, which a compared literal is cast to. */
  valueType: "VARCHAR" | "DOUBLE" | "BOOLEAN";
  nonEmptyPredicate: string;
};

function _buildValueProjection(
  options: Readonly<{ quotedCol: string; dataType: AvaDataType.T }>,
): ValueProjection {
  const { quotedCol, dataType } = options;
  return match(dataType)
    .with("varchar", () => {
      const trimmedExpr = buildTrimmedTextSql(quotedCol);
      return {
        valueExpr: trimmedExpr,
        valueType: "VARCHAR" as const,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL AND ${trimmedExpr} <> ''`,
      };
    })
    .with("bigint", () => {
      return {
        valueExpr: `CAST(${quotedCol} AS VARCHAR)`,
        valueType: "VARCHAR" as const,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .with("double", "boolean", (rawType) => {
      return {
        valueExpr: quotedCol,
        valueType:
          rawType === "double" ? ("DOUBLE" as const) : ("BOOLEAN" as const),
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .with("date", "time", "timestamp", () => {
      return {
        valueExpr: `CAST(${quotedCol} AS VARCHAR)`,
        valueType: "VARCHAR" as const,
        nonEmptyPredicate: `${quotedCol} IS NOT NULL`,
      };
    })
    .exhaustive();
}

/**
 * Restricts the query to the listed values. Each literal is cast to the
 * column's own type because a value's text differs between JavaScript and
 * DuckDB, for example `1` and `1.0`.
 */
function _buildValuesClause(
  options: Readonly<{
    projection: ValueProjection;
    values: readonly string[] | undefined;
  }>,
): string {
  const { projection, values } = options;
  if (values === undefined || values.length === 0) {
    return "";
  }
  const literals = values.map((value) => {
    return `TRY_CAST(${quoteSqlLiteral(value)} AS ${projection.valueType})`;
  });
  return ` AND ${projection.valueExpr} IN (${literals.join(", ")})`;
}

type BuildColumnDistinctValuesSqlOptions = {
  relation: ColumnDistinctValuesRelation;
  dataType: AvaDataType.T;
  limit: number;
  search?: string;
  values?: readonly string[];
};

/**
 * Builds a DuckDB query returning the top distinct non-null values and row
 * counts for one column, plus `total_distinct_count` and `total_row_count`
 * across every value, including those past `limit`. A non-empty `values`
 * keeps only those values, for example to count ones outside the top.
 *
 * Reusable across any `QueryDataSource` consumer, such as categorical map
 * classification or filter value pickers.
 */
export function buildColumnDistinctValuesSql(
  options: Readonly<BuildColumnDistinctValuesSqlOptions>,
): string {
  const { relation, dataType, limit, search, values } = options;
  const quotedCol = quoteSqlIdentifier(relation.columnName);
  const projection = _buildValueProjection({ quotedCol, dataType });
  const { valueExpr, nonEmptyPredicate } = projection;
  const valuesClause = _buildValuesClause({ projection, values });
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
    `  WHERE ${nonEmptyPredicate}${searchClause}${valuesClause}`,
    "  GROUP BY 1",
    ")",
    "SELECT",
    '  "value",',
    '  "row_count",',
    '  count(*) OVER () AS "total_distinct_count",',
    '  CAST(sum("row_count") OVER () AS BIGINT) AS "total_row_count"',
    "FROM grouped",
    'ORDER BY "row_count" DESC, CAST("value" AS VARCHAR) ASC',
    `LIMIT ${clampedLimit}`,
  ].join("\n");
}
