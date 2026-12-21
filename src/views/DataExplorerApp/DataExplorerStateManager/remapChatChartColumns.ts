import { isPlainObject, makeBucketMap, makeMap } from "@avandar/utils";
import { Parser } from "node-sql-parser";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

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
    return JSON.stringify(statement, (_key, value: unknown) => {
      if (isPlainObject(value) && value.type === "select") {
        return {
          ...value,
          where: undefined,
          having: undefined,
          orderby: undefined,
          limit: undefined,
        };
      }
      return value;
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
 * Keeps chart settings through a chat refinement that assigned new IDs to
 * the same projections. Called by setColumnBindings for the active chart
 * only. Manual SQL edits use the usual provisional binding rules.
 */
export function remapChatChartColumns({
  config,
  previous,
  current,
}: Readonly<{
  config: AvaVizConfig.T;
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}>): AvaVizConfig.T {
  if (config.vizType === "table" || previous.scopeKey !== current.scopeKey) {
    return config;
  }
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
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
  return AvaVizConfigs.remapColumnIds({ config, mappings });
}
