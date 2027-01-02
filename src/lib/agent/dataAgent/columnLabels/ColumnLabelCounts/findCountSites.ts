import { propEq } from "@avandar/utils";
import { LabelCondition } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/LabelCondition";
import {
  getListItemsFromNode,
  isNestedQuery,
} from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/labelConditionAstHelpers";
import { UnreadableConditionError } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/UnreadableConditionError";
import {
  COMPARISON_OPERATORS,
  getAstNodes,
  getFunctionName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { LabelContext } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelCounts/LabelCondition";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/**
 * One place that counts only some rows of a query, such as `FILTER`. True
 * when rows with the label may be counted there.
 */
export type CountSite = (label: string) => boolean;

type ColumnNames = LabelContext["columnNames"];

const COUNT_IF_FUNCTIONS = new Set(["COUNT_IF", "COUNTIF"]);

const CONDITION_OPERATORS = new Set([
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
      LabelCondition.evaluate(condition, { columnNames, label }) !== "dropped"
    );
  };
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
  return !isLiteral && !LabelCondition.usesLabelColumn(result, columnNames);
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
  context: Readonly<LabelContext>;
}): unknown[] {
  const { caseNode, branches } = options;
  const whens = branches.filter(propEq("type", "when")).map((branch) => {
    const verdict = isAstNode(caseNode.expr)
      ? LabelCondition.evaluateCaseMatch(
          { subject: caseNode.expr, value: branch.cond },
          context,
        )
      : LabelCondition.evaluate(branch.cond, context);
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
  const elseBranch = branches.find(propEq("type", "else"));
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
      return (
        !isAstNode(result) ||
        result.type === "null" ||
        (!countNullOnly &&
          result.type === "number" &&
          Number(result.value) === 0)
      );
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
  return isAstNode(filter) &&
    LabelCondition.usesLabelColumn(filter.where, columnNames)
    ? [_createConditionSite({ condition: filter.where, columnNames })]
    : [];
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
      return (
        child.type === "case" &&
        LabelCondition.usesLabelColumn(child, columnNames)
      );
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
  if (
    !isAstNode(value) ||
    !LabelCondition.usesLabelColumn(value, columnNames)
  ) {
    return [];
  }
  if (isNestedQuery(value) || value.type === "column_ref") {
    return [];
  }
  if (value.type === "case") {
    return [_createCaseSite({ caseNode: value, columnNames })];
  }
  if (
    value.type === "function" &&
    COUNT_IF_FUNCTIONS.has(getFunctionName(value) ?? "")
  ) {
    return [
      _createConditionSite({
        condition: getListItemsFromNode(value.args)[0],
        columnNames,
      }),
    ];
  }
  if (value.type === "aggr_func") {
    return _getAggregateSites({ node: value, columnNames });
  }
  if (
    (value.type === "binary_expr" || value.type === "unary_expr") &&
    CONDITION_OPERATORS.has(String(value.operator).toUpperCase())
  ) {
    throw new UnreadableConditionError();
  }
  return findCountSites(Object.values(value), columnNames);
}
