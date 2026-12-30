import { setValue } from "@avandar/utils";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";

type BindChartColumnsOptions = {
  blockId: string;
  settings: ChartGadgetSettings;
  columns: readonly QueryResult.Column[];
  /** False while the displayed result belongs to a previous query. */
  columnsAreCurrent?: boolean;
  /** Only a successful author-written SQL run opts into name matching. */
  refitInvalidColumnNames?: boolean;
};

type BoundChartColumns = {
  columns: readonly QueryResult.ColumnWithId[];
  vizConfig: AvaVizConfig.T;
  registry: QueryResultColumnBindings.Registry;
};

function _replaceColumnId({
  config,
  target,
  replacement,
}: {
  config: AvaVizConfig.T;
  target: string;
  replacement: QueryResult.ColumnWithId["id"] | undefined;
}): AvaVizConfig.T {
  if (config.vizType === "plugin") {
    return {
      ...config,
      columnSettings: {
        ...config.columnSettings,
        [target.slice("columnSettings.".length)]: replacement,
      },
    };
  }
  // Slot paths come from the config's runtime descriptors, so TypeScript
  // cannot verify them against the union's nested property paths.
  return setValue(
    config as never,
    target as never,
    replacement as never,
  ) as AvaVizConfig.T;
}

function _refitInvalidColumnIds({
  config,
  previous,
  columns,
}: Readonly<{
  config: AvaVizConfig.T;
  previous: QueryResultColumnBindings.Registry | undefined;
  columns: readonly QueryResult.ColumnWithId[];
}>): AvaVizConfig.T {
  return makeColumnSlotsFromAvaVizConfig(config).reduce(
    (updatedConfig, slot) => {
      if (
        !slot.key ||
        columns.some((column) => {
          return column.id === slot.key;
        })
      ) {
        return updatedConfig;
      }
      const prior =
        previous?.columns.filter((column) => {
          return column.id === slot.key;
        }) ?? [];
      const matches =
        prior.length === 1
          ? columns.filter((column) => {
              return column.name === prior[0]!.name;
            })
          : [];
      const replacement = matches.length === 1 ? matches[0]!.id : undefined;
      return _replaceColumnId({
        config: updatedConfig,
        target: slot.target,
        replacement,
      });
    },
    config,
  );
}

function _reconcileChartColumns({
  blockId,
  sql,
  currentColumns,
  previous,
}: {
  blockId: string;
  sql: string;
  currentColumns: readonly QueryResult.Column[];
  previous: QueryResultColumnBindings.Registry | undefined;
}) {
  return reconcileQueryResultColumnBindings({
    scopeKey: blockId,
    sqlKey: sql,
    columns: currentColumns,
    projections: makeProjectionDescriptorsFromSql({
      sql,
      columns: currentColumns,
    }),
    previous,
  });
}

function _hydrateBoundConfig({
  settings,
  binding,
  previous,
  refitInvalidColumnNames,
}: {
  settings: ChartGadgetSettings;
  binding: ReturnType<typeof reconcileQueryResultColumnBindings>;
  previous: QueryResultColumnBindings.Registry | undefined;
  refitInvalidColumnNames: boolean;
}): AvaVizConfig.T {
  const config =
    settings.columns.keyedBy === "columnId"
      ? settings.columns.vizConfig
      : AvaVizConfigs.makeFromUiVizConfig({
          config: settings.columns.vizConfig,
          columns: binding.columns,
        }).config;
  return AvaVizConfigs.hydrateFromQueryResult(
    refitInvalidColumnNames
      ? _refitInvalidColumnIds({ config, previous, columns: binding.columns })
      : config,
    binding.columns,
  );
}

/**
 * Matches a chart's saved slots to its result columns, adopting copied slots
 * for their owning block. Settings can retain their saved bindings while old
 * rows remain visible, and refit unresolved slots after a confirmed SQL edit.
 */
export function bindChartColumns({
  blockId,
  settings,
  columns,
  columnsAreCurrent = true,
  refitInvalidColumnNames = false,
}: Readonly<BindChartColumnsOptions>): BoundChartColumns {
  const { sql } = settings.query;
  const saved =
    settings.columns.keyedBy === "columnId" ? settings.columns : undefined;
  const previous =
    saved && saved.registry.scopeKey !== blockId
      ? { ...saved.registry, scopeKey: blockId }
      : saved?.registry;
  if (
    !columnsAreCurrent &&
    saved &&
    previous &&
    previous.sqlKey !== sql.trim().replace(/;$/, "").trimEnd()
  ) {
    return {
      columns: saved.registry.columns,
      registry: previous,
      vizConfig: saved.vizConfig,
    };
  }
  const binding = _reconcileChartColumns({
    blockId,
    sql,
    currentColumns: columnsAreCurrent ? columns : (previous?.columns ?? []),
    previous,
  });
  return {
    columns: binding.columns,
    registry: binding.registry,
    vizConfig: _hydrateBoundConfig({
      settings,
      binding,
      previous,
      refitInvalidColumnNames,
    }),
  };
}
