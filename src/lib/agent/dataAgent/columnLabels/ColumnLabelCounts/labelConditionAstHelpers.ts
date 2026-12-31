import { isAstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";
import type { AstNode } from "@/lib/agent/dataAgent/pagePrivacy/sqlAstHelpers";

/** Whether a node is a nested query, which is read on its own. */
export function isNestedQuery(node: AstNode): boolean {
  return node.type === "select" || isAstNode(node.ast);
}

/** The items of a list node, such as a function's arguments. */
export function getListItemsFromNode(value: unknown): readonly unknown[] {
  return isAstNode(value) && Array.isArray(value.value) ? value.value : [];
}
