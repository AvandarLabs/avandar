import { propEq, setValue } from "@avandar/utils";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { makeColumnSlotsFromAvaVizConfig } from "$/models/vizs/AvaVizConfig/makeColumnSlotsFromAvaVizConfig";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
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

type ColumnRefitOptions = {
  previous: QueryResultColumnBindings.Registry | undefined;
  columns: readonly QueryResult.ColumnWithId[];
  rawColumns: readonly QueryResult.Column[];
};

function _getReplacementColumnId(
  options: Readonly<ColumnRefitOptions & { key: QueryColumn.Id | undefined }>,
): QueryColumn.Id | undefined {
  const { key, previous, columns, rawColumns } = options;
  if (!key || columns.some(propEq("id", key))) {
    return key;
  }
  const prior = previous?.columns.filter(propEq("id", key)) ?? [];
  const matchesName = (column: QueryResult.Column) => {
    return column.name.toLowerCase() === prior[0]?.name.toLowerCase();
  };
  const matches = columns.filter(matchesName);
  const numMatchingRawColumns = rawColumns.filter(matchesName).length;
  // The saved ID holds an unresolved choice against automatic hydration.
  const unique = numMatchingRawColumns === 1 && matches.length === 1;
  return prior.length === 1 && (numMatchingRawColumns === 0 || unique)
    ? matches[0]?.id
    : key;
}

function _refitInvalidColumnIds({
  config,
  ...options
}: Readonly<ColumnRefitOptions & { config: AvaVizConfig.T }>): AvaVizConfig.T {
  const retiredSeries = new Set<number>();
  const updated = makeColumnSlotsFromAvaVizConfig(config).reduce(
    (updatedConfig, slot) => {
      const replacement = _getReplacementColumnId({
        ...options,
        key: slot.key,
      });
      if (replacement === slot.key) {
        return updatedConfig;
      }
      if (replacement === undefined && slot.target.startsWith("series.")) {
        retiredSeries.add(Number(slot.target.split(".")[1]));
      }
      return _replaceColumnId({
        config: updatedConfig,
        target: slot.target,
        replacement,
      });
    },
    config,
  );
  return "series" in updated
    ? ({
        ...updated,
        series: updated.series.filter((_, index) => {
          return !retiredSeries.has(index);
        }),
      } as AvaVizConfig.T)
    : updated;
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

function _hydrateWithDrafts({
  config,
  columns,
}: {
  config: AvaVizConfig.T;
  columns: readonly QueryResult.ColumnWithId[];
}): AvaVizConfig.T {
  const slots = makeColumnSlotsFromAvaVizConfig(config);
  // Drafts stay intact but do not block a drawable automatic series.
  if (
    "series" in config &&
    !config.series.some((_, index) => {
      return !slots.some((slot) => {
        return (
          slot.target.startsWith(`series.${index}.`) && slot.key === undefined
        );
      });
    })
  ) {
    const hydrated = AvaVizConfigs.hydrateFromQueryResult<
      typeof config.vizType
    >({ ...config, series: [] }, columns);
    return {
      ...hydrated,
      series: [...hydrated.series, ...config.series],
    } as AvaVizConfig.T;
  }
  return AvaVizConfigs.hydrateFromQueryResult(config, columns);
}

function _hydrateBoundConfig({
  settings,
  binding,
  refitInvalidColumnNames,
  rawColumns,
}: {
  settings: ChartGadgetSettings;
  binding: ReturnType<typeof reconcileQueryResultColumnBindings>;
  refitInvalidColumnNames: boolean;
  rawColumns: readonly QueryResult.Column[];
}): AvaVizConfig.T {
  let config =
    settings.columns.keyedBy === "columnId"
      ? settings.columns.vizConfig
      : AvaVizConfigs.makeFromUiVizConfig({
          config: settings.columns.vizConfig,
          columns: binding.columns,
        }).config;
  if (refitInvalidColumnNames) {
    config = _refitInvalidColumnIds({
      config,
      columns: binding.columns,
      rawColumns,
      previous:
        settings.columns.keyedBy === "columnId"
          ? settings.columns.registry
          : undefined,
    });
  }
  return _hydrateWithDrafts({ config, columns: binding.columns });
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
      refitInvalidColumnNames,
      rawColumns: columns,
    }),
  };
}
