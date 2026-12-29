import { SqlLiterals } from "$/agent/pageContext/SqlLiterals";

/** AST node types that hold a string value a person could be named by. */
const STRING_LITERAL_TYPES: ReadonlySet<string> = new Set([
  "single_quote_string",
  "string",
  "date",
  "time",
  "timestamp",
  "datetime",
]);

/**
 * AST node types that are whole statements, not expressions. A statement
 * that reads a personal column says nothing about its other literals.
 */
const STATEMENT_TYPES: ReadonlySet<string> = new Set([
  "select",
  "insert",
  "update",
  "delete",
  "create",
  "drop",
  "alter",
]);

/** Operators that test one side against values on the other. */
export const COMPARISON_OPERATORS: ReadonlySet<string> = new Set([
  "=",
  "<>",
  "!=",
  "<",
  ">",
  "<=",
  ">=",
  "IN",
  "NOT IN",
  "LIKE",
  "NOT LIKE",
  "ILIKE",
  "NOT ILIKE",
  "SIMILAR TO",
  "NOT SIMILAR TO",
  "BETWEEN",
  "NOT BETWEEN",
  "~",
  "~*",
  "!~",
  "!~*",
  "IS",
  "IS NOT",
]);

/** AST node types the parser gives a number (`bigint` past 2^53). */
const NUMBER_LITERAL_TYPES: ReadonlySet<string> = new Set(["number", "bigint"]);

/** Connectives whose two sides are separate conditions. */
const CONNECTIVE_OPERATORS: ReadonlySet<string> = new Set(["AND", "OR", "XOR"]);

/**
 * Functions whose result is still the value they are given, up to case,
 * spacing, accents, or joining, so comparing their result names a person
 * as much as comparing the column does.
 */
export const VALUE_KEEPING_FUNCTIONS: ReadonlySet<string> = new Set([
  "LOWER",
  "UPPER",
  "LCASE",
  "UCASE",
  "TRIM",
  "LTRIM",
  "RTRIM",
  "CONCAT",
  "CONCAT_WS",
  "COALESCE",
  "STRIP_ACCENTS",
  "NFC_NORMALIZE",
]);

/** Functions that pick columns by a name written as a literal. */
export const COLUMN_PICKING_FUNCTIONS: ReadonlySet<string> = new Set([
  "COLUMNS",
]);

/**
 * Permissive SQL parser AST node shape produced by `node-sql-parser` and
 * consumed by the SQL literal and expression inspection helpers.
 */
export type AstNode = Record<string, unknown>;

/** Type guard for non-null plain AST node objects. */
export function isAstNode(value: unknown): value is AstNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Every AST node in a subtree, the root first. */
export function getAstNodes(value: unknown): AstNode[] {
  if (Array.isArray(value)) {
    return value.flatMap(getAstNodes);
  }
  if (!isAstNode(value)) {
    return [];
  }
  return [value, ...Object.values(value).flatMap(getAstNodes)];
}

/** A column reference's name, whether written quoted or not. */
export function getColumnName(node: AstNode): string | undefined {
  const { column } = node;
  if (typeof column === "string") {
    return column;
  }
  const expr = isAstNode(column) ? column.expr : undefined;
  return isAstNode(expr) && typeof expr.value === "string"
    ? expr.value
    : undefined;
}

/** A function call's name in upper case, such as `COLUMNS`. */
export function getFunctionName(node: AstNode): string | undefined {
  const parts = isAstNode(node.name) ? node.name.name : undefined;
  const first = Array.isArray(parts) ? parts[0] : undefined;
  return isAstNode(first) && typeof first.value === "string"
    ? first.value.toUpperCase()
    : undefined;
}

/** The key of a node that is a string or number literal, if it is one. */
export function getLiteralKey(node: AstNode): string | undefined {
  if (STRING_LITERAL_TYPES.has(String(node.type))) {
    const value = String(node.value).replaceAll("''", "'");
    return SqlLiterals.getKey({ kind: "string", value });
  }
  if (NUMBER_LITERAL_TYPES.has(String(node.type))) {
    // The text scanner reads a minus sign as an operator, so keys drop it.
    const text = String(node.value).replace(/^-/, "");
    const value = SqlLiterals.getNumberValue(text);
    return SqlLiterals.getKey({ kind: "number", value });
  }
  return undefined;
}

/** The keys of the string and number literals in a subtree. */
export function getLiteralKeys(subtree: unknown): string[] {
  return getAstNodes(subtree).flatMap((node) => {
    const key = getLiteralKey(node);
    return key === undefined ? [] : [key];
  });
}

/**
 * The keys of the literals that are one side of a comparison themselves:
 * the side, an element of its list (`IN`, `BETWEEN`), or a cast of either.
 */
export function getDirectLiteralKeys(side: unknown): string[] {
  const items =
    isAstNode(side) && side.type === "expr_list" && Array.isArray(side.value)
      ? side.value
      : [side];
  return items.flatMap((item) => {
    const literal = isAstNode(item) && item.type === "cast" ? item.expr : item;
    const key = isAstNode(literal) ? getLiteralKey(literal) : undefined;
    return key === undefined ? [] : [key];
  });
}

/** True when the parser rounded a number, so its key would not match. */
export function hasRoundedNumber(ast: unknown): boolean {
  return getAstNodes(ast).some((node) => {
    return (
      node.type === "number" &&
      typeof node.value === "number" &&
      Number.isInteger(node.value) &&
      !Number.isSafeInteger(node.value)
    );
  });
}

/**
 * True for an expression node whose literals all go with it: anything but a
 * statement, an AND/OR between separate conditions, or a bare literal or
 * column. Every operator, function, CASE, cast, and BETWEEN counts, so an
 * unfamiliar construct fails closed.
 */
export function isExpressionNode(node: AstNode): boolean {
  const type = String(node.type ?? "");
  if (type === "" || STATEMENT_TYPES.has(type) || type === "column_ref") {
    return false;
  }
  return !(
    type === "binary_expr" &&
    CONNECTIVE_OPERATORS.has(String(node.operator).toUpperCase())
  );
}
