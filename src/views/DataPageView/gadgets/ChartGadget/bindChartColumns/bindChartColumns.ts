import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

/** Matches saved chart settings to the columns returned by its query. */
export function bindChartColumns({
  blockId,
  settings,
  columns,
}: Readonly<{
  blockId: string;
  settings: ChartGadgetSettings;
  columns: readonly QueryResult.Column[];
}>): {
  columns: readonly QueryResult.ColumnWithId[];
  vizConfig: AvaVizConfig.T;
  registry: QueryResultColumnBindingRegistry;
} {
  const { sql } = settings.query;
  const binding = reconcileQueryResultColumnBindings({
    scopeKey: blockId,
    sqlKey: sql,
    columns,
    projections: makeProjectionDescriptorsFromSql({ sql, columns }),
    previous:
      settings.columns.keyedBy === "columnId"
        ? settings.columns.registry
        : undefined,
  });
  const config =
    settings.columns.keyedBy === "columnId"
      ? settings.columns.vizConfig
      : AvaVizConfigs.makeFromUiVizConfig({
          config: settings.columns.vizConfig,
          columns: binding.columns,
        }).config;
  return {
    columns: binding.columns,
    registry: binding.registry,
    vizConfig: AvaVizConfigs.hydrateFromQueryResult(config, binding.columns),
  };
}
