import {
  columnRefName,
  extractValueList,
  getBlankCheckColumnNameFromAstNode,
  getBoolFromAstNode,
  getFunctionArgsFromAstNode,
  getFunctionNameFromAstNode,
  isEmptyStringLiteral,
  literalValue,
  toFilterOperator,
  unwrapLowerCall,
} from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlAstReaders.ts";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType.ts";
import type {
  ColumnNameQueryFilterGroup,
  ColumnNameQueryFilterRule,
  QueryFilterCombinator,
  ColumnNameQueryFilterGroup as QueryFilterGroup,
  QueryFilterOperator,
  ColumnNameQueryFilterRule as QueryFilterRule,
} from "$/models/queries/StructuredQuery/QueryFilter.types.ts";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types.ts";

export { parseHavingNode } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/parseHavingNode.ts";

type QueryFilter = ColumnNameQueryFilterGroup | ColumnNameQueryFilterRule;

const _NEGATED_OPERATOR: Partial<
  Record<QueryFilterOperator, QueryFilterOperator>
> = {
  contains: "not_contains",
  starts_with: "not_starts_with",
  ends_with: "not_ends_with",
  matches_regex: "not_matches_regex",
};

const _TEXT_FUNCTION_OPERATORS = new Map<
  string,
  "contains" | "starts_with" | "ends_with"
>([
  ["contains", "contains"],
  ["starts_with", "starts_with"],
  ["ends_with", "ends_with"],
]);

function _parseRegexpPredicate(node: unknown): QueryFilterRule | undefined {
  const [column, pattern] = getFunctionArgsFromAstNode(node);
  const columnName = columnRefName(column);
  const value = literalValue(pattern);
  if (columnName === undefined || value === undefined || value === null) {
    return undefined;
  }
  return { type: "rule", columnName, operator: "matches_regex", value };
}

/**
 * Parses the function-call predicates the renderer emits for text matching:
 * `contains`, `starts_with`, `ends_with` (each optionally wrapped in `lower`
 * on both sides), and `regexp_matches`.
 */
function _parseFunctionPredicate(node: unknown): QueryFilterRule | undefined {
  const name = getFunctionNameFromAstNode(node);
  if (!name) {
    return undefined;
  }
  if (name === "regexp_matches") {
    return _parseRegexpPredicate(node);
  }
  const operator = _TEXT_FUNCTION_OPERATORS.get(name);
  if (!operator) {
    return undefined;
  }
  const [left, right] = getFunctionArgsFromAstNode(node);
  const unwrappedLeft = unwrapLowerCall(left);
  const unwrappedRight = unwrapLowerCall(right);
  const columnName = columnRefName(unwrappedLeft.inner);
  const value = literalValue(unwrappedRight.inner);
  if (columnName === undefined || value === undefined || value === null) {
    return undefined;
  }
  const rule: QueryFilterRule = { type: "rule", columnName, operator, value };
  return unwrappedLeft.wasLowered ? rule : { ...rule, matchCase: true };
}

/**
 * Column data types keyed by column name, used to stamp `columnDataType` onto
 * parsed rules so a rule read back from SQL renders typed literals exactly like
 * one authored in the form.
 */
export type ParsedFilterColumnTypes = Record<string, AvaDataType.T>;

/**
 * Stamps each rule with its column's data type, so a filter read back from SQL
 * renders typed literals exactly like one authored in the form. Without it a
 * numeric rule parsed from `"total" > 30` would re-render as `> '30'`.
 */
export function stampFilterColumnTypes(
  options: Readonly<{
    node: QueryFilter;
    columnTypes: Readonly<ParsedFilterColumnTypes>;
  }>,
): QueryFilter {
  const { node, columnTypes } = options;
  if (node.type === "group") {
    return {
      ...node,
      rules: node.rules.map((child) => {
        return stampFilterColumnTypes({ node: child, columnTypes });
      }),
    };
  }
  const dataType = columnTypes[node.columnName];
  return dataType === undefined ? node : { ...node, columnDataType: dataType };
}

function _appendToGroup({
  rules,
  child,
  combinator,
}: {
  rules: QueryFilter[];
  child: QueryFilter | undefined;
  combinator: QueryFilterCombinator;
}): void {
  if (!child) {
    return;
  }
  if (child.type === "group" && child.combinator === combinator) {
    child.rules.forEach((nested) => {
      rules.push(nested);
    });
    return;
  }
  rules.push(child);
}

function _parseWhereGroup({
  obj,
  combinator,
  unmappedReasons,
}: {
  obj: Record<string, unknown>;
  combinator: QueryFilterCombinator;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryFilterGroup | undefined {
  const left = parseWhereNode(obj.left, unmappedReasons);
  const right = parseWhereNode(obj.right, unmappedReasons);
  const rules: QueryFilter[] = [];
  _appendToGroup({ rules, child: left, combinator });
  _appendToGroup({ rules, child: right, combinator });
  return rules.length === 0 ? undefined : { type: "group", combinator, rules };
}

function _parseUnaryWhereNode({
  obj,
  unmappedReasons,
}: {
  obj: Record<string, unknown>;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryFilterRule | undefined {
  const inner = _parseFunctionPredicate(obj.expr);
  if (inner) {
    return {
      ...inner,
      operator: _NEGATED_OPERATOR[inner.operator] ?? inner.operator,
    };
  }
  unmappedReasons.push({
    code: "whereUnsupportedNode",
    nodeType: "unary_expr",
  });
  return undefined;
}

function _parseIsComparison(options: {
  columnName: string;
  operator: "IS" | "IS NOT";
  rightNode: unknown;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryFilterRule | undefined {
  const { columnName, operator, rightNode, unmappedReasons } = options;
  const rightType = (rightNode as { type?: string } | null)?.type;
  if (rightType === "null") {
    return {
      type: "rule",
      columnName,
      operator: operator === "IS" ? "is_null" : "is_not_null",
      value: null,
    };
  }
  const booleanLiteral = getBoolFromAstNode(rightNode);
  if (booleanLiteral !== undefined) {
    const isTrue = operator === "IS" ? booleanLiteral : !booleanLiteral;
    return {
      type: "rule",
      columnName,
      operator: isTrue ? "is_true" : "is_false",
      value: null,
    };
  }
  unmappedReasons.push({ code: "whereNonNullRightSide", operator });
  return undefined;
}

type ParseMultiValueComparisonOptions = {
  columnName: string;
  operator: "BETWEEN" | "NOT BETWEEN" | "IN" | "NOT IN";
  rightNode: unknown;
  isCaseFolded: boolean;
  unmappedReasons: SqlFailedMappingReason[];
};

function _parseMultiValueComparison(
  options: ParseMultiValueComparisonOptions,
): QueryFilterRule | undefined {
  const { columnName, operator, rightNode, isCaseFolded, unmappedReasons } =
    options;
  const valueList = extractValueList(rightNode);
  if (operator === "BETWEEN" || operator === "NOT BETWEEN") {
    if (!valueList || valueList.length !== 2) {
      unmappedReasons.push({ code: "whereBetweenUnrepresentable", columnName });
      return undefined;
    }
    return {
      type: "rule",
      columnName,
      operator: operator === "BETWEEN" ? "between" : "not_between",
      value: valueList,
    };
  }
  if (!valueList) {
    unmappedReasons.push({
      code: "whereNonLiteralList",
      operator,
      columnName,
    });
    return undefined;
  }
  return {
    type: "rule",
    columnName,
    operator: operator === "IN" ? "in" : "not_in",
    value: valueList,
    ...(isCaseFolded ? {} : { matchCase: true }),
  };
}

type ParseScalarComparisonOptions = {
  columnName: string;
  operator: string;
  rightNode: unknown;
  isCaseFolded: boolean;
  unmappedReasons: SqlFailedMappingReason[];
};

function _parseScalarComparison(
  options: ParseScalarComparisonOptions,
): QueryFilterRule | undefined {
  const { columnName, operator, rightNode, isCaseFolded, unmappedReasons } =
    options;
  const filterOp = toFilterOperator(operator);
  if (!filterOp) {
    unmappedReasons.push({ code: "whereUnsupportedOperator", operator });
    return undefined;
  }
  const literal = literalValue(unwrapLowerCall(rightNode).inner);
  if (literal === undefined) {
    unmappedReasons.push({ code: "whereNonLiteralComparison", columnName });
    return undefined;
  }
  const isEquality = filterOp === "=" || filterOp === "!=";
  return {
    type: "rule",
    columnName,
    operator: filterOp,
    value: literal,
    ...(isEquality && !isCaseFolded ? { matchCase: true } : {}),
  };
}

function _isMultiValueOperator(
  operator: string,
): operator is "BETWEEN" | "NOT BETWEEN" | "IN" | "NOT IN" {
  return (
    operator === "BETWEEN" ||
    operator === "NOT BETWEEN" ||
    operator === "IN" ||
    operator === "NOT IN"
  );
}

function _parseLeafComparison({
  obj,
  operator,
  unmappedReasons,
}: {
  obj: Record<string, unknown>;
  operator: string;
  unmappedReasons: SqlFailedMappingReason[];
}): QueryFilterRule | undefined {
  // Leaf comparison. The left side may be wrapped in `lower(...)` when the
  // rule folds case, which is how `matchCase` survives the round trip.
  const unwrappedLeft = unwrapLowerCall(obj.left);
  const columnName = columnRefName(unwrappedLeft.inner);
  const isCaseFolded = unwrappedLeft.wasLowered;
  if (!columnName) {
    unmappedReasons.push({ code: "whereNonColumnLeftSide" });
    return undefined;
  }
  if (operator === "IS" || operator === "IS NOT") {
    return _parseIsComparison({
      columnName,
      operator,
      rightNode: obj.right,
      unmappedReasons,
    });
  }
  if (_isMultiValueOperator(operator)) {
    return _parseMultiValueComparison({
      columnName,
      operator,
      rightNode: obj.right,
      isCaseFolded,
      unmappedReasons,
    });
  }
  return _parseScalarComparison({
    columnName,
    operator,
    rightNode: obj.right,
    isCaseFolded,
    unmappedReasons,
  });
}

function _parseBlankCheckComparison({
  obj,
  operator,
}: {
  obj: Record<string, unknown>;
  operator: string;
}): QueryFilterRule | undefined {
  const blankColumn = getBlankCheckColumnNameFromAstNode(obj.left);
  if (
    blankColumn === undefined ||
    !isEmptyStringLiteral(obj.right) ||
    (operator !== "=" && operator !== "<>" && operator !== "!=")
  ) {
    return undefined;
  }
  return {
    type: "rule",
    columnName: blankColumn,
    operator: operator === "=" ? "is_blank" : "is_not_blank",
    value: null,
  };
}

/** Parses a SQL WHERE AST node into a filter tree. */
export function parseWhereNode(
  node: unknown,
  unmappedReasons: SqlFailedMappingReason[],
): QueryFilter | undefined {
  if (node === null || typeof node !== "object") {
    return undefined;
  }
  const obj = node as Record<string, unknown>;
  if (
    obj.type === "unary_expr" &&
    String(obj.operator ?? "").toUpperCase() === "NOT"
  ) {
    return _parseUnaryWhereNode({ obj, unmappedReasons });
  }
  if (obj.type === "function") {
    const rule = _parseFunctionPredicate(obj);
    if (!rule) {
      unmappedReasons.push({
        code: "whereUnsupportedNode",
        nodeType: `function:${getFunctionNameFromAstNode(obj) ?? "unknown"}`,
      });
    }
    return rule;
  }
  if (obj.type !== "binary_expr") {
    unmappedReasons.push({
      code: "whereUnsupportedNode",
      nodeType: String(obj.type),
    });
    return undefined;
  }
  const operator = String(obj.operator ?? "").toUpperCase();
  if (operator === "AND" || operator === "OR") {
    return _parseWhereGroup({ obj, combinator: operator, unmappedReasons });
  }
  return (
    _parseBlankCheckComparison({ obj, operator }) ??
    _parseLeafComparison({ obj, operator, unmappedReasons })
  );
}
