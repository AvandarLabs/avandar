import {
  getListItemsFromNode,
  isNestedQuery,
} from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/labelConditionAstHelpers";
import { UnreadableConditionError } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/UnreadableConditionError";
import {
  getColumnName,
  getFunctionName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/** One label, and every name the SQL gives the column that holds it. */
export type LabelContext = {
  /** Lower-case names. SQL names are not case-sensitive. */
  columnNames: ReadonlySet<string>;
  label: string;
};

/**
 * What a condition does to the rows with a label. `maybe` is for conditions
 * that depend on other columns.
 */
export type LabelVerdict = "kept" | "dropped" | "maybe";

const TEXT_FUNCTIONS: Record<string, (text: string) => string> = {
  LOWER: (text) => {
    return text.toLowerCase();
  },
  LCASE: (text) => {
    return text.toLowerCase();
  },
  UPPER: (text) => {
    return text.toUpperCase();
  },
  UCASE: (text) => {
    return text.toUpperCase();
  },
  TRIM: (text) => {
    return text.trim();
  },
  LTRIM: (text) => {
    return text.trimStart();
  },
  RTRIM: (text) => {
    return text.trimEnd();
  },
  STRIP_ACCENTS: (text) => {
    return text.normalize("NFD").replace(/\p{Mn}+/gu, "");
  },
};

const TEXT_TYPES = new Set(["VARCHAR", "TEXT", "STRING"]);

const NEGATED_OPERATORS: Record<string, string> = {
  "<>": "=",
  "!=": "=",
  "NOT IN": "IN",
  "NOT LIKE": "LIKE",
  "NOT ILIKE": "ILIKE",
  "IS NOT": "IS",
};

function _negate(verdict: LabelVerdict): LabelVerdict {
  return verdict === "maybe"
    ? "maybe"
    : verdict === "kept"
      ? "dropped"
      : "kept";
}

function _toVerdict(isKept: boolean): LabelVerdict {
  return isKept ? "kept" : "dropped";
}

/** Whether an expression reads the label's column, nested queries aside. */
function _usesLabelColumn(
  value: unknown,
  columnNames: ReadonlySet<string>,
): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => {
      return _usesLabelColumn(item, columnNames);
    });
  }
  if (!isAstNode(value) || isNestedQuery(value)) {
    return false;
  }
  return value.type === "column_ref"
    ? columnNames.has((getColumnName(value) ?? "").toLowerCase())
    : _usesLabelColumn(Object.values(value), columnNames);
}

function _isTextCast(node: AstNode): boolean {
  const target = Array.isArray(node.target) ? node.target[0] : undefined;
  return (
    node.type === "cast" &&
    isAstNode(target) &&
    TEXT_TYPES.has(String(target.dataType).toUpperCase())
  );
}

/** The text an expression has on a row with the label, if it has one. */
function _readText({
  node,
  context,
}: {
  node: unknown;
  context: Readonly<LabelContext>;
}): string | undefined {
  if (!isAstNode(node)) {
    return undefined;
  }
  if (node.type === "single_quote_string" || node.type === "string") {
    return String(node.value).replaceAll("''", "'");
  }
  if (node.type === "column_ref") {
    return _usesLabelColumn(node, context.columnNames)
      ? context.label
      : undefined;
  }
  if (_isTextCast(node)) {
    return _readText({ node: node.expr, context });
  }
  const args = node.type === "function" ? getListItemsFromNode(node.args) : [];
  const toText = TEXT_FUNCTIONS[getFunctionName(node) ?? ""];
  const text =
    args.length === 1 ? _readText({ node: args[0], context }) : undefined;
  return toText && text !== undefined ? toText(text) : undefined;
}

/** A LIKE pattern as a regular expression over the whole text. */
function _toLikePattern({
  pattern,
  isCaseSensitive,
}: {
  pattern: string;
  isCaseSensitive: boolean;
}): RegExp {
  const source = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replaceAll("%", ".*")
    .replaceAll("_", ".");
  return new RegExp(`^${source}$`, isCaseSensitive ? "su" : "siu");
}

function _isColumnReference(node: unknown): boolean {
  return isAstNode(node) && node.type === "column_ref";
}

/** One comparison, with `operator` in its positive form. */
type Comparison = Readonly<{ operator: string; left: unknown; right: unknown }>;

/** Whether the label is in a list of plain texts. Undefined for others. */
function _compareWithList({
  text,
  list,
  context,
}: {
  text: string;
  list: unknown;
  context: Readonly<LabelContext>;
}): LabelVerdict | undefined {
  const values = getListItemsFromNode(list).map((item) => {
    return _readText({ node: item, context });
  });
  const isPlainList = values.length > 0 && !values.includes(undefined);
  return isPlainList ? _toVerdict(values.includes(text)) : undefined;
}

/** Compares two texts. Undefined for an operator the app does not read. */
function _compareTexts({
  operator,
  left,
  right,
}: {
  operator: string;
  left: string;
  right: string;
}): LabelVerdict | undefined {
  if (operator === "=") {
    return _toVerdict(left === right);
  }
  const isPattern = operator === "LIKE" || operator === "ILIKE";
  return isPattern
    ? _toVerdict(
        _toLikePattern({
          pattern: right,
          isCaseSensitive: operator === "LIKE",
        }).test(left),
      )
    : undefined;
}

/**
 * The verdict when only one side is a text: a stored label is never null,
 * may be in a list, and may equal another column on some row.
 */
function _compareOneText({
  comparison,
  left,
  right,
  context,
}: {
  comparison: Comparison;
  left: string | undefined;
  right: string | undefined;
  context: Readonly<LabelContext>;
}): LabelVerdict | undefined {
  const { operator } = comparison;
  const isNullTest =
    operator === "IS" &&
    isAstNode(comparison.right) &&
    comparison.right.type === "null";
  if (isNullTest && left !== undefined) {
    return "dropped";
  }
  if (operator === "IN" && left !== undefined) {
    return _compareWithList({ text: left, list: comparison.right, context });
  }
  const otherSide = left === undefined ? comparison.left : comparison.right;
  const isJoinedToOtherColumn =
    operator === "=" &&
    (left !== undefined || right !== undefined) &&
    _isColumnReference(otherSide);
  return isJoinedToOtherColumn ? "maybe" : undefined;
}

/** Compares the label's text with the right side of the operator. */
function _compare({
  comparison,
  context,
}: {
  comparison: Comparison;
  context: Readonly<LabelContext>;
}): LabelVerdict {
  const left = _readText({ node: comparison.left, context });
  const right = _readText({ node: comparison.right, context });
  const verdict =
    left !== undefined && right !== undefined
      ? _compareTexts({ operator: comparison.operator, left, right })
      : _compareOneText({ comparison, left, right, context });
  if (verdict === undefined) {
    throw new UnreadableConditionError();
  }
  return verdict;
}

function _evaluateComparison({
  node,
  context,
}: {
  node: AstNode;
  context: Readonly<LabelContext>;
}): LabelVerdict {
  const operator = String(node.operator).toUpperCase();
  const positive = NEGATED_OPERATORS[operator];
  const verdict = _compare({
    comparison: {
      operator: positive ?? operator,
      left: node.left,
      right: node.right,
    },
    context,
  });
  return positive === undefined ? verdict : _negate(verdict);
}

function _combine({
  operator,
  verdicts,
}: {
  operator: "AND" | "OR";
  verdicts: readonly LabelVerdict[];
}): LabelVerdict {
  const deciding: LabelVerdict = operator === "AND" ? "dropped" : "kept";
  const neutral: LabelVerdict = operator === "AND" ? "kept" : "dropped";
  if (verdicts.includes(deciding)) {
    return deciding;
  }
  return verdicts.every((verdict) => {
    return verdict === neutral;
  })
    ? neutral
    : "maybe";
}

/** The condition a NOT negates, if the node is one. */
function _getNegatedCondition(node: AstNode): unknown {
  if (node.type === "unary_expr" && node.operator === "NOT") {
    return node.expr;
  }
  return node.type === "function" && getFunctionName(node) === "NOT"
    ? getListItemsFromNode(node.args)[0]
    : undefined;
}

/**
 * Whether rows with one label pass a SQL condition: certainly, certainly
 * not, or depending on other columns. Reads `=`, `IN`, `LIKE`, `IS NULL`,
 * their negations, AND, OR, NOT, and text functions such as LOWER. Throws
 * `UnreadableConditionError` for any other condition on the label's column,
 * so a caller never mistakes one for no condition.
 */
function _evaluate(
  node: unknown,
  context: Readonly<LabelContext>,
): LabelVerdict {
  if (!isAstNode(node) || !_usesLabelColumn(node, context.columnNames)) {
    return isAstNode(node) && node.type === "bool"
      ? _toVerdict(node.value === true)
      : "maybe";
  }
  const negated = _getNegatedCondition(node);
  if (negated !== undefined) {
    return _negate(_evaluate(negated, context));
  }
  if (node.type !== "binary_expr") {
    throw new UnreadableConditionError();
  }
  const { operator } = node;
  if (operator === "AND" || operator === "OR") {
    return _combine({
      operator,
      verdicts: [node.left, node.right].map((side) => {
        return _evaluate(side, context);
      }),
    });
  }
  return _evaluateComparison({ node, context });
}

/** Whether rows with the label pass `CASE column WHEN value`. */
function _evaluateCaseMatch(
  options: Readonly<{ subject: unknown; value: unknown }>,
  context: Readonly<LabelContext>,
): LabelVerdict {
  return _compare({
    comparison: { operator: "=", left: options.subject, right: options.value },
    context,
  });
}

/**
 * Tests what a SQL condition does to rows with a shared label. Used by
 * `ColumnLabelCounts`, `findCountSites`, and `ColumnAliasAnalysis`.
 */
export const LabelCondition = {
  /** Whether an expression reads the label's column outside nested queries. */
  usesLabelColumn: _usesLabelColumn,

  /** Whether rows with the label pass a condition. */
  evaluate: _evaluate,

  /** Whether rows with the label match a CASE branch. */
  evaluateCaseMatch: _evaluateCaseMatch,
};
