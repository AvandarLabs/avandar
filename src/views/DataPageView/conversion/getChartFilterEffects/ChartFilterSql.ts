import { isPlainObject, isString } from "@avandar/utils";
import { Parser } from "node-sql-parser";
import { columnRefName } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders";

const PARSER = new Parser();

function _readChartSelect(sql: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = PARSER.astify(sql, { database: "Postgresql" });
    const statement: unknown =
      Array.isArray(parsed) && parsed.length === 1 ? parsed[0] : parsed;
    return isPlainObject(statement) && statement.type === "select"
      ? statement
      : undefined;
  } catch {
    return undefined;
  }
}

function _getChartSqlIdentifier(value: unknown): string | undefined {
  if (isString(value)) {
    return value;
  }
  return isPlainObject(value) && isString(value.value)
    ? value.value
    : undefined;
}

function _getPlainChartColumnName(node: unknown): string | undefined {
  if (!isPlainObject(node) || node.collate || node.array_index) {
    return undefined;
  }
  return node.type === "star" ||
    (node.type === "column_ref" && node.column === "*")
    ? "*"
    : columnRefName(node);
}

function _findChartColumnByName<T extends { name: string }>(
  columns: readonly T[],
  name: string,
): T | undefined {
  const exact = columns.filter((column) => {
    return column.name === name;
  });
  const matches =
    exact.length > 0
      ? exact
      : columns.filter((column) => {
          return column.name.toLowerCase() === name.toLowerCase();
        });
  return matches.length === 1 ? matches[0] : undefined;
}

/** Reads legacy chart SQL and finds the result columns named by its filters. */
export const ChartFilterSql = {
  /** Reads the outer SELECT for chart filter lineage and filter equivalence. */
  readChartSelect: _readChartSelect,

  /** Reads a relation identifier in the parser's qualified and plain forms. */
  getChartSqlIdentifier: _getChartSqlIdentifier,

  /** Reads a projection or grouping expression that is a plain column. */
  getPlainChartColumnName: _getPlainChartColumnName,

  /** Finds one name, preferring exact matches for legacy result filters. */
  findChartColumnByName: _findChartColumnByName,
};
