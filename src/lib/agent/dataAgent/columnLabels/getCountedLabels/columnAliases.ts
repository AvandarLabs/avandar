import { usesLabelColumn } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/evaluateLabelCondition";
import { findCountSites } from "@/lib/agent/dataAgent/columnLabels/getCountedLabels/findCountSites";
import {
  getAstNodes,
  getColumnName,
  isAstNode,
} from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/**
 * Every name a query gives a column, starting from the names given. Called
 * by `getCountedLabels`.
 */
export function getColumnAliases({
  statement,
  names,
}: {
  statement: AstNode;
  names: ReadonlySet<string>;
}): ReadonlySet<string> {
  const aliases = getAstNodes(statement).flatMap((node) => {
    const { expr, as } = node;
    const isRenamedColumn =
      typeof as === "string" &&
      isAstNode(expr) &&
      expr.type === "column_ref" &&
      names.has((getColumnName(expr) ?? "").toLowerCase());
    return isRenamedColumn ? [as.toLowerCase()] : [];
  });
  const withAliases = new Set([...names, ...aliases]);
  return withAliases.size === names.size
    ? names
    : getColumnAliases({ statement, names: withAliases });
}

/**
 * Whether the query names a changed form of the column, such as
 * `lower("Estado") AS s`, and uses that name again. A condition on it is
 * not one on the stored labels. Called by `getCountedLabels`.
 */
export function reusesChangedColumn({
  statement,
  columnNames,
}: {
  statement: AstNode;
  columnNames: ReadonlySet<string>;
}): boolean {
  const nodes = getAstNodes(statement);
  const changedNames = nodes.flatMap((node) => {
    const { expr, as } = node;
    const isChanged =
      typeof as === "string" &&
      isAstNode(expr) &&
      (expr.type === "function" || expr.type === "cast") &&
      findCountSites(expr, columnNames).length === 0 &&
      usesLabelColumn(expr, columnNames);
    return isChanged ? [as.toLowerCase()] : [];
  });
  return nodes.some((node) => {
    return (
      node.type === "column_ref" &&
      changedNames.includes((getColumnName(node) ?? "").toLowerCase())
    );
  });
}
