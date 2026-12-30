import {
  evaluateCaseMatch,
  evaluateLabelCondition,
  getListItems,
  isNestedQuery,
  UnreadableConditionError,
  usesLabelColumn,
} from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/evaluateLabelCondition";
import {
  COMPARISON_OPERATORS,
  getAstNodes,
  getFunctionName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { LabelContext } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/evaluateLabelCondition";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/**
 * One place that counts only some rows of a query, such as `FILTER`. True
 * when rows with the label may be counted there.
 */
export type CountSite = (label: string) => boolean;

type ColumnNames = LabelContext["columnNames"];

const COUNT_IF_FUNCTIONS: ReadonlySet<string> = new Set([
  "COUNT_IF",
  "COUNTIF",
]);

const CONDITION_OPERATORS: ReadonlySet<string> = new Set([
  ...COMPARISON_OPERATORS,
  "AND",
  "OR",
  "NOT",
]);

function _createConditionSite({
  condition,
  columnNames,
}: {
  condition: unknown;
  columnNames: ColumnNames;
}): CountSite {
  return (label) => {
    return (
      evaluateLabelCondition(condition, { columnNames, label }) !== "dropped"
    );
  };
}

function _isZeroOrNull(result: unknown): boolean {
  return (
    !isAstNode(result) ||
    result.type === "null" ||
    (result.type === "number" && Number(result.value) === 0)
  );
}

/**
 * Whether a CASE result leaves the column's values as they are: 0, 1, NULL,
 * or an amount from another column. Any other result gives the labels new
 * names, which this module does not follow.
 */
function _isCountResult({
  result,
  columnNames,
}: {
  result: unknown;
  columnNames: ColumnNames;
}): boolean {
  if (!isAstNode(result) || result.type === "null") {
    return true;
  }
  if (result.type === "number") {
    return [0, 1].includes(Number(result.value));
  }
  const isLiteral = ["single_quote_string", "string", "bool"].includes(
    String(result.type),
  );
  return !isLiteral && !usesLabelColumn(result, columnNames);
}

/**
 * The results a CASE may give on a row with the label: those of every WHEN
 * that may match before one that certainly does, and of ELSE when none does.
 */
function _getPossibleResults({
  options,
  context,
}: {
  options: Readonly<{ caseNode: AstNode; branches: readonly AstNode[] }>;
  context: LabelContext;
}): unknown[] {
  const { caseNode, branches } = options;
  const whens = branches
    .filter((branch) => {
      return branch.type === "when";
    })
    .map((branch) => {
      const verdict = isAstNode(caseNode.expr)
        ? evaluateCaseMatch(
            { subject: caseNode.expr, value: branch.cond },
            context,
          )
        : evaluateLabelCondition(branch.cond, context);
      return { result: branch.result, verdict };
    });
  const certainIndex = whens.findIndex((when) => {
    return when.verdict === "kept";
  });
  const reachable =
    certainIndex === -1 ? whens : whens.slice(0, certainIndex + 1);
  const results = reachable.flatMap((when) => {
    return when.verdict === "dropped" ? [] : [when.result];
  });
  const elseBranch = branches.find((branch) => {
    return branch.type === "else";
  });
  return certainIndex === -1 ? [...results, elseBranch?.result] : results;
}

function _createCaseSite({
  caseNode,
  columnNames,
  countNullOnly = false,
}: {
  caseNode: AstNode;
  columnNames: ColumnNames;
  countNullOnly?: boolean;
}): CountSite {
  const branches = Array.isArray(caseNode.args)
    ? caseNode.args.filter(isAstNode)
    : [];
  const hasOnlyCountResults = branches.every((branch) => {
    return _isCountResult({ result: branch.result, columnNames });
  });
  if (!hasOnlyCountResults) {
    throw new UnreadableConditionError();
  }
  return (label) => {
    return !_getPossibleResults({
      options: { caseNode, branches },
      context: { columnNames, label },
    }).every((result) => {
      return countNullOnly
        ? !isAstNode(result) || result.type === "null"
        : _isZeroOrNull(result);
    });
  };
}

/** The rows an aggregate's FILTER counts, when it reads the column. */
function _getFilterSites({
  node,
  columnNames,
}: {
  node: AstNode;
  columnNames: ColumnNames;
}): CountSite[] {
  const { filter } = node;
  return isAstNode(filter) && usesLabelColumn(filter.where, columnNames)
    ? [_createConditionSite({ condition: filter.where, columnNames })]
    : [];
}

function _isCountIf(node: AstNode): boolean {
  return (
    node.type === "function" &&
    COUNT_IF_FUNCTIONS.has(getFunctionName(node) ?? "")
  );
}

/** Whether a node turns the column into true or false for display. */
function _isShownCondition(node: AstNode): boolean {
  return (
    (node.type === "binary_expr" || node.type === "unary_expr") &&
    CONDITION_OPERATORS.has(String(node.operator).toUpperCase())
  );
}

function _getAggregateSites({
  node,
  columnNames,
}: {
  node: AstNode;
  columnNames: ColumnNames;
}): CountSite[] {
  const argument = isAstNode(node.args) ? node.args.expr : undefined;
  if (String(node.name).toUpperCase() === "COUNT") {
    if (isAstNode(argument) && argument.type === "case") {
      return [
        ..._getFilterSites({ node, columnNames }),
        _createCaseSite({
          caseNode: argument,
          columnNames,
          countNullOnly: true,
        }),
      ];
    }
    const hasNestedCase = getAstNodes(argument).some((child) => {
      return child.type === "case" && usesLabelColumn(child, columnNames);
    });
    if (hasNestedCase) {
      throw new UnreadableConditionError();
    }
  }
  return [
    ..._getFilterSites({ node, columnNames }),
    ...findCountSites(node.args, columnNames),
  ];
}

/**
 * Every place in an expression that counts rows by the label's column:
 * `FILTER`, `count_if`, and CASE with counting results. An expression that
 * only shows the column has none. Throws `UnreadableConditionError` when
 * the expression renames the labels or tests them in another way.
 */
export function findCountSites(
  value: unknown,
  columnNames: ColumnNames,
): CountSite[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      return findCountSites(item, columnNames);
    });
  }
  if (!isAstNode(value) || !usesLabelColumn(value, columnNames)) {
    return [];
  }
  if (isNestedQuery(value) || value.type === "column_ref") {
    return [];
  }
  if (value.type === "case") {
    return [_createCaseSite({ caseNode: value, columnNames })];
  }
  if (_isCountIf(value)) {
    return [
      _createConditionSite({
        condition: getListItems(value.args)[0],
        columnNames,
      }),
    ];
  }
  if (value.type === "aggr_func") {
    return _getAggregateSites({ node: value, columnNames });
  }
  if (_isShownCondition(value)) {
    throw new UnreadableConditionError();
  }
  return findCountSites(Object.values(value), columnNames);
}
