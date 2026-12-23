import { isNotEmpty, objectValuesMap, setValue } from "@avandar/utils";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import {
  isSameColumnSchema,
  makeStateFromPluginVizConfig,
  makeVizConfigMemoriesFromState,
} from "@/views/DataExplorerApp/DataExplorerStateManager/dataExplorerStateHelpers";
import { makeChatColumnMappingsFromBindings } from "@/views/DataExplorerApp/DataExplorerStateManager/makeChatColumnMappingsFromBindings";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type {
  DataExplorerAppState,
  PendingChatQuery,
} from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

function _activateBuiltInVizType(
  options: Readonly<{
    state: DataExplorerAppState;
    target: AvaVizConfig.Type;
  }>,
): DataExplorerAppState {
  const { state, target } = options;
  const { vizConfig, query, vizConfigMemory, lastResultColumns } = state;

  // A bare "plugin" type names no plugin chart type, so there is nothing
  // to activate.
  if (vizConfig.vizType === target || target === "plugin") {
    return state;
  }

  const rememberedVizConfig = vizConfigMemory[target];
  const initialVizConfig =
    rememberedVizConfig ?? AvaVizConfigs.convertVizConfig(vizConfig, target);
  const nextVizConfig =
    lastResultColumns !== undefined
      ? AvaVizConfigs.hydrateFromQueryResult(
          initialVizConfig,
          lastResultColumns,
        )
      : rememberedVizConfig === undefined && state.isStructuredQueryInSync
        ? AvaVizConfigs.hydrateFromQuery(initialVizConfig, query)
        : initialVizConfig;

  return {
    ...state,
    ...makeVizConfigMemoriesFromState(state),
    vizConfig: nextVizConfig,
    pendingUrlVizConfig: undefined,
  };
}

/**
 * Fits the chart to a chat answer's result. A chart whose columns are all in
 * the result is kept. Otherwise an answer that asked for a chart gets a fresh
 * one of that type built from the result's columns, and an answer that asked
 * for none gets the table.
 */
function _makeVizConfigForChatResult(
  options: Readonly<{
    vizConfig: AvaVizConfig.T;
    columns: readonly QueryResult.ColumnWithId[];
    pendingChatQuery: PendingChatQuery;
  }>,
): AvaVizConfig.T {
  const { vizConfig, columns, pendingChatQuery } = options;
  if (AvaVizConfigs.isSatisfiedByColumns({ config: vizConfig, columns })) {
    return vizConfig;
  }
  if (
    pendingChatQuery.chartPolicy !== "rebuild" ||
    vizConfig.vizType === "plugin"
  ) {
    return { vizType: "table" };
  }
  const freshChart = AvaVizConfigs.hydrateFromQueryResult(
    AvaVizConfigs.makeEmptyConfig(vizConfig.vizType),
    columns,
  );
  return AvaVizConfigs.isSatisfiedByColumns({ config: freshChart, columns })
    ? freshChart
    : { vizType: "table" };
}

/**
 * The chart to show over a new query result: the active config, or the one
 * restored from the URL, with its empty slots filled from the result's
 * columns, then fitted to the result when it answers a chat query.
 */
function _makeVizConfigForQueryResult(
  options: Readonly<{
    state: DataExplorerAppState;
    columns: readonly QueryResult.ColumnWithId[];
  }>,
): Pick<
  DataExplorerAppState,
  "vizConfig" | "vizConfigMemory" | "pluginVizConfigMemory"
> {
  const { state, columns } = options;
  const { pendingUrlVizConfig, pendingChatQuery } = state;
  const hydratedVizConfig = AvaVizConfigs.hydrateFromQueryResult(
    pendingUrlVizConfig
      ? AvaVizConfigs.makeFromUiVizConfig({
          config: pendingUrlVizConfig,
          columns: columns,
        }).config
      : state.vizConfig,
    columns,
  );
  const vizConfig =
    pendingChatQuery &&
    pendingChatQuery.chartPolicy !== "preserve" &&
    pendingChatQuery.rawSql === state.rawSql
      ? _makeVizConfigForChatResult({
          vizConfig: hydratedVizConfig,
          columns,
          pendingChatQuery,
        })
      : hydratedVizConfig;
  const memories =
    vizConfig === hydratedVizConfig
      ? state
      : makeVizConfigMemoriesFromState({
          ...state,
          vizConfig: hydratedVizConfig,
        });
  return {
    vizConfig,
    vizConfigMemory: memories.vizConfigMemory,
    pluginVizConfigMemory: memories.pluginVizConfigMemory,
  };
}

/** Keep the pending query's column mapping without replacing manual edits. */
function _preserveChart(state: DataExplorerAppState): DataExplorerAppState {
  const { pendingChatQuery } = state;
  if (!pendingChatQuery || pendingChatQuery.chartPolicy === "preserve") {
    return state;
  }
  return {
    ...state,
    pendingChatQuery: { ...pendingChatQuery, chartPolicy: "preserve" },
  };
}

/**
 * The Data Explorer actions that switch visualization types, reconcile chart
 * configs with query results, and remap provisional column bindings.
 *
 * Spread into the actions of `DataExplorerStateManager`, its only user.
 */
export const DataExplorerVizActions = {
  /**
   * Activates a visualization type while preserving its most recent config.
   * A built-in type restores its remembered config or converts the active
   * one, then fills empty slots. A plugin chart config, built by the viz
   * type picker, gives way to the config remembered for its plugin chart
   * type when there is one.
   */
  setActiveVizType: (
    state: DataExplorerAppState,
    target: AvaVizConfig.Type | AvaVizConfig.Plugin,
  ): DataExplorerAppState => {
    const nextState =
      typeof target === "string"
        ? _activateBuiltInVizType({ state, target })
        : makeStateFromPluginVizConfig({ state, pluginVizConfig: target });
    return _preserveChart(nextState);
  },

  /**
   * Marks the SQL now in `rawSql` as a chat answer's and switches to the
   * chart type the answer asked for, if any. When that SQL's result arrives,
   * `syncVizFromQueryResult` checks the chart against its columns. Dispatch
   * it right after the `setRawSql` that applies the answer's SQL.
   */
  applyChatQueryViz: (
    state: DataExplorerAppState,
    chartType: AvaVizConfig.Type | undefined,
  ): DataExplorerAppState => {
    const nextState =
      chartType === undefined
        ? state
        : _activateBuiltInVizType({ state, target: chartType });
    return {
      ...nextState,
      pendingUrlVizConfig: undefined,
      pendingChatQuery: {
        rawSql: state.rawSql,
        chartPolicy: chartType === undefined ? "table" : "rebuild",
      },
    };
  },

  /**
   * Holds a chart config restored from the URL until a query result can bind
   * its `QueryResult` column names to column IDs. Shows an empty chart of the
   * restored type meanwhile.
   */
  restoreVizConfigFromUrl: (
    state: DataExplorerAppState,
    urlVizConfig: UiVizConfig,
  ): DataExplorerAppState => {
    return {
      ...state,
      vizConfig:
        urlVizConfig.vizType === "plugin"
          ? { ...urlVizConfig, columnSettings: {} }
          : AvaVizConfigs.makeEmptyConfig(urlVizConfig.vizType),
      pendingUrlVizConfig: urlVizConfig,
    };
  },

  /**
   * Seeds unconfigured slots from the result's columns and preserves owned
   * selections while their `QueryResult` column is unavailable. A chart
   * config restored from the URL is first bound to these columns by
   * `QueryResult` column name.
   *
   * The result of a chat answer's SQL is the exception to preserving: the
   * user did not write that query, so a chart that cannot be drawn from its
   * columns is replaced. See `applyChatQueryViz`.
   */
  syncVizFromQueryResult: (
    state: DataExplorerAppState,
    columns: readonly QueryResult.ColumnWithId[],
  ): DataExplorerAppState => {
    const { pendingUrlVizConfig, pendingChatQuery } = state;
    const resultViz = _makeVizConfigForQueryResult({ state, columns });

    const columnsChanged = !isSameColumnSchema({
      previousColumns: state.lastResultColumns,
      currentColumns: columns,
    });
    const vizConfigChanged = !AvaVizConfigs.isEqual(
      resultViz.vizConfig,
      state.vizConfig,
    );

    if (
      !columnsChanged &&
      !vizConfigChanged &&
      !pendingUrlVizConfig &&
      !pendingChatQuery
    ) {
      return state;
    }

    return {
      ...state,
      ...resultViz,
      vizConfig: vizConfigChanged ? resultViz.vizConfig : state.vizConfig,
      ...(columnsChanged ? { lastResultColumns: columns } : {}),
      pendingUrlVizConfig: undefined,
      pendingChatQuery: undefined,
    };
  },

  /**
   * Stores the column bindings of the latest bound query result, which the
   * next result is bound from and "Save to dashboard" saves with the chart.
   * Chart configs on provisional SQL column IDs, remembered ones included,
   * move to the IDs these bindings give the same expressions.
   */
  setColumnBindings: (
    state: DataExplorerAppState,
    columnBindings: QueryResultColumnBindingRegistry,
  ): DataExplorerAppState => {
    const previous = state.columnBindings;
    if (!previous) {
      return { ...state, columnBindings };
    }
    const bindings = { previous, current: columnBindings };
    const mappings =
      state.pendingChatQuery &&
      (state.vizConfig.vizType !== "table" ||
        isNotEmpty(state.vizConfigMemory) ||
        isNotEmpty(state.pluginVizConfigMemory))
        ? makeChatColumnMappingsFromBindings(bindings)
        : undefined;
    const remapConfig = (config: AvaVizConfig.T): AvaVizConfig.T => {
      const bound = AvaVizConfigs.remapProvisionalColumnIds({
        config,
        ...bindings,
      });
      return mappings
        ? AvaVizConfigs.remapColumnIds({ config: bound, mappings })
        : bound;
    };
    const vizConfigMemory = Object.fromEntries(
      Object.entries(state.vizConfigMemory).map(([type, config]) => {
        return [type, remapConfig(config)];
      }),
    ) as Partial<AvaVizConfig.Registry>;
    const pluginVizConfigMemory = objectValuesMap(
      state.pluginVizConfigMemory,
      (config) => {
        const remapped = remapConfig(config);
        return remapped.vizType === "plugin" ? remapped : config;
      },
    );
    return {
      ...state,
      columnBindings,
      vizConfig: remapConfig(state.vizConfig),
      vizConfigMemory,
      pluginVizConfigMemory,
    };
  },

  /** Applies an explicit chart edit, replacing any URL-restored chart. */
  setVizConfig: (
    state: DataExplorerAppState,
    vizConfig: AvaVizConfig.T,
  ): DataExplorerAppState => {
    return _preserveChart({
      ...setValue(state, "vizConfig", vizConfig),
      pendingUrlVizConfig: undefined,
    });
  },
};
