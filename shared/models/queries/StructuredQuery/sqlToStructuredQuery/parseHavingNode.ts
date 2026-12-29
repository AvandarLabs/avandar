import {
  columnRefName,
  literalValue,
  toFilterOperator,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders.ts";
import type {
  ColumnNameQueryFilterGroup,
  ColumnNameQueryFilterRule,
  QueryFilterCombinator,
  ColumnNameQueryFilterRule as QueryFilterRule,
} from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";

type QueryFilter = ColumnNameQueryFilterGroup | ColumnNameQueryFilterRule;

function _getHavingColumnName({
  left,
  unmappedReasons,
}: {
  left: Record<string, unknown> | null;
  unmappedReasons: SqlFailedMappingReason[];
}): string | undefined {
  if (left?.type === "aggr_func") {
    const funcName = String(left.name ?? "");
    const args = left.args as { expr?: unknown } | undefined;
    const innerCol = columnRefName(args?.expr);
    if (innerCol) {
      return `${funcName.toLowerCase()}(${innerCol})`;
    }
    unmappedReasons.push({
      code: "havingComplexAggregateArgument",
      funcName,
    });
    return funcName.toLowerCase();
  }
  if (left?.type === "column_ref") {
    return columnRefName(left);
  }
  return undefined;
}

function _parseHavingGroup({
  obj,
  operator,
  unmappedReasons,
}: {
  obj: Record<string, unknown>;
  operator: QueryFilterCombinator;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryFilter | undefined {
  const left = parseHavingNode(obj.left, unmappedReasons);
  const right = parseHavingNode(obj.right, unmappedReasons);
  const rules = [left, right].filter((rule): rule is QueryFilter => {
    return rule !== undefined;
  });
  if (rules.length === 0) {
    return undefined;
  }
  return { type: "group", combinator: operator, rules };
}

/**
 * Parse a HAVING clause AST node into a filter tree. HAVING typically
 * references aggregate functions; we treat the aggregate as the column
 * (e.g. `count(age)` becomes a rule on the column "age" with an explicit
 * `COUNT(...)` prefix preserved in the renderer).
 */
export function parseHavingNode(
  node: unknown,
  unmappedReasons: SqlFailedMappingReason[],
): QueryFilter | undefined {
  if (node === null || typeof node !== "object") {
    return undefined;
  }
  const obj = node as Record<string, unknown>;
  if (obj.type !== "binary_expr") {
    unmappedReasons.push({
      code: "havingUnsupportedNode",
      nodeType: String(obj.type),
    });
    return undefined;
  }
  const operator = String(obj.operator ?? "").toUpperCase();
  if (operator === "AND" || operator === "OR") {
    return _parseHavingGroup({ obj, operator, unmappedReasons });
  }

  const columnName = _getHavingColumnName({
    left: obj.left as Record<string, unknown> | null,
    unmappedReasons,
  });
  if (!columnName) {
    unmappedReasons.push({ code: "havingUnrepresentableLeftSide" });
    return undefined;
  }

  const filterOp = toFilterOperator(operator);
  if (!filterOp) {
    unmappedReasons.push({ code: "havingUnsupportedOperator", operator });
    return undefined;
  }
  const literal = literalValue(obj.right);
  if (literal === undefined) {
    unmappedReasons.push({ code: "havingNonLiteralComparison", columnName });
    return undefined;
  }
  const rule: QueryFilterRule = {
    type: "rule",
    columnName,
    operator: filterOp,
    value: literal,
  };
  return rule;
}
