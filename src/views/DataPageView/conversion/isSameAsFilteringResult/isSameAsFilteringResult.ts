import { isPlainObject, traverse } from "@avandar/utils";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { getFunctionNameFromAstNode } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders";
import { RelationRef } from "$/models/relations/RelationRef/RelationRef";
import {
  findChartColumnByName,
  getChartSqlIdentifier,
  getPlainChartColumnName,
  readChartSelect,
} from "../getChartFilterEffects/chartFilterSql";

const GROUPING_SETS = new Set(["cube", "grouping sets", "rollup"]);

function _canPushFilterIntoSelect(ast: Record<string, unknown>): boolean {
  if (
    ast.with ||
    ast._next ||
    ast.set_op ||
    ast.window ||
    (isPlainObject(ast.limit) &&
      Array.isArray(ast.limit.value) &&
      ast.limit.value.length > 0) ||
    (isPlainObject(ast.distinct) && ast.distinct.type === "DISTINCT ON")
  ) {
    return false;
  }
  let hasUnsafeExpression = false;
  traverse(Object.values(ast), (node) => {
    if (isPlainObject(node) && (node.type === "select" || node.over)) {
      hasUnsafeExpression = true;
    }
  });
  return !hasUnsafeExpression;
}

function _keepsGroups({
  groupBy,
  having,
  selected,
}: Readonly<{
  groupBy: unknown;
  having: unknown;
  selected: { index: number; field: string; name: string };
}>): boolean {
  if (!groupBy) {
    return !having;
  }
  if (
    !isPlainObject(groupBy) ||
    !Array.isArray(groupBy.columns) ||
    groupBy.columns.some((node: unknown) => {
      return GROUPING_SETS.has(getFunctionNameFromAstNode(node) ?? "");
    })
  ) {
    return false;
  }
  return groupBy.columns.some((node: unknown) => {
    if (isPlainObject(node) && node.type === "number") {
      return node.value === selected.index + 1;
    }
    const name = getPlainChartColumnName(node)?.toLowerCase();
    return (
      name === selected.field.toLowerCase() ||
      name === selected.name.toLowerCase()
    );
  });
}

/**
 * Tells chart filter conversion whether moving a result filter to source rows
 * preserves the selected rows and numbers for this result column.
 */
export function isSameAsFilteringResult({
  sql,
  columnName,
}: Readonly<{ sql: string; columnName: string }>): boolean {
  if (!GadgetSql.canFilterSourceRows(sql)) {
    return true;
  }
  const ast = readChartSelect(sql);
  if (
    !ast ||
    !_canPushFilterIntoSelect(ast) ||
    !Array.isArray(ast.from) ||
    ast.from.length !== 1 ||
    !Array.isArray(ast.columns)
  ) {
    return false;
  }
  const table: unknown = ast.from[0];
  if (
    !isPlainObject(table) ||
    typeof table.table !== "string" ||
    RelationRef.fromTableName(table.table.toLowerCase())?.kind !== "dataset"
  ) {
    return false;
  }

  const entries = ast.columns.flatMap((column: unknown, index) => {
    if (!isPlainObject(column)) {
      return [];
    }
    const field = getPlainChartColumnName(column.expr);
    const name = getChartSqlIdentifier(column.as) ?? field;
    return name === undefined ? [] : [{ name, field, index }];
  });
  const selected = findChartColumnByName(entries, columnName);
  if (!selected?.field || selected.field === "*") {
    return false;
  }

  return _keepsGroups({
    groupBy: ast.groupby,
    having: ast.having,
    selected: { ...selected, field: selected.field },
  });
}
