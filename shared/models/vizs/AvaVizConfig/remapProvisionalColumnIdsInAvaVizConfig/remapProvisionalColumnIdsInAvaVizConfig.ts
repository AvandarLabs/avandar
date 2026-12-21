import { propEq } from "@avandar/utils";
import { remapColumnIdsInAvaVizConfig } from "$/models/vizs/AvaVizConfig/remapColumnIdsInAvaVizConfig.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types.ts";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig.ts";

function _createTransitionMap({
  previous,
  current,
}: {
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}): Map<QueryColumn.Id, QueryColumn.Id> {
  const mappings = new Map<QueryColumn.Id, QueryColumn.Id>();
  if (previous.scopeKey !== current.scopeKey) {
    return mappings;
  }
  previous.columns.forEach((column) => {
    if (
      !column.sqlExpressionKey ||
      column.expressionKey !== column.sqlExpressionKey
    ) {
      return;
    }
    const oldMatches = previous.columns.filter(
      propEq("sqlExpressionKey", column.sqlExpressionKey),
    );
    const newMatches = current.columns.filter((candidate) => {
      return (
        candidate.sqlExpressionKey === column.sqlExpressionKey &&
        candidate.expressionKey !== candidate.sqlExpressionKey
      );
    });
    const matches =
      oldMatches.length === 1 && newMatches.length === 1
        ? newMatches
        : newMatches.filter((candidate) => {
            return (
              candidate.name === column.name &&
              oldMatches.filter(propEq("name", column.name)).length === 1
            );
          });
    if (matches.length === 1) {
      mappings.set(column.id, matches[0]!.id);
    }
  });
  return mappings;
}

/**
 * Replaces provisional SQL column IDs in a chart config with the IDs of the
 * same expressions in the current result, when that match is unique. Slots
 * without a unique match keep their ID.
 *
 * Use it when a new result's column bindings replace the previous ones for
 * the same query owner, for example so a chart built on a raw SQL result
 * keeps its columns once those columns get query builder IDs.
 */
export function remapProvisionalColumnIdsInAvaVizConfig({
  config,
  previous,
  current,
}: Readonly<{
  config: AvaVizConfig.T;
  previous: QueryResultColumnBindingRegistry;
  current: QueryResultColumnBindingRegistry;
}>): AvaVizConfig.T {
  return remapColumnIdsInAvaVizConfig({
    config,
    mappings: _createTransitionMap({ previous, current }),
  });
}
