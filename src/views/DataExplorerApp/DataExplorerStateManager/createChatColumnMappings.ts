import { isPlainObject, makeBucketMap, makeMap } from "@avandar/utils";
import { Parser } from "node-sql-parser";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";

// For expressions without projection descriptors, matching aliases alone
// cannot distinguish a filter refinement from a different calculation.
function _buildQueryShape(sql: string): string | undefined {
  try {
    const parsed: unknown = new Parser().astify(sql, {
      database: "postgresql",
    });
    const statement: unknown =
      Array.isArray(parsed) && parsed.length === 1 ? parsed[0] : parsed;
    if (!isPlainObject(statement) || statement.type !== "select") {
      return undefined;
    }
    // Only changes to the outer row selection are refinements. Ordering,
    // filters and limits in subqueries can change the measure itself.
    return JSON.stringify({
      ...statement,
      where: undefined,
      having: undefined,
      orderby: undefined,
      limit: undefined,
    });
  } catch {
    return undefined;
  }
}

function _hasSameQueryShape({
  previous,
  current,
}: {
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}): boolean {
  const shape = _buildQueryShape(previous.sqlKey);
  return shape !== undefined && shape === _buildQueryShape(current.sqlKey);
}

/**
 * Finds new IDs for the same projections after a chat refinement.
 * setColumnBindings applies these replacements to the active chart and
 * both chart memories before replacing the previous result bindings.
 */
export function createChatColumnMappings({
  previous,
  current,
}: Readonly<{
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}>): ReadonlyMap<QueryColumn.Id, QueryColumn.Id> {
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
  if (previous.scopeKey !== current.scopeKey) {
    return mappings;
  }
  const byName = makeMap(current.columns, { key: "name" });
  const oldGroups = makeBucketMap(previous.columns, { key: "expressionKey" });
  const newGroups = makeBucketMap(current.columns, { key: "expressionKey" });
  let isSameShape: boolean | undefined;
  previous.columns.forEach((column) => {
    const key = column.expressionKey;
    const group = newGroups.get(key);
    const isUnique =
      key !== undefined &&
      group?.length === 1 &&
      oldGroups.get(key)?.length === 1;
    const replacement = isUnique ? group[0] : byName.get(column.name);
    if (
      !replacement ||
      replacement.expressionKey !== key ||
      replacement.id === column.id ||
      replacement.dataType !== column.dataType
    ) {
      return;
    }
    if (key === undefined) {
      isSameShape ??= _hasSameQueryShape({ previous, current });
      if (!isSameShape) {
        return;
      }
    }
    mappings.set(column.id, replacement.id);
  });
  return mappings;
}
