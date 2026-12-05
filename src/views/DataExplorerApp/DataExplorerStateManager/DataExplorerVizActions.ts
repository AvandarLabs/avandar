import { setValue } from "@avandar/utils";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import {
  isSameColumnSchema,
  makePluginVizConfigMemoryFromBindings,
  makeStateFromPluginVizConfig,
  makeVizConfigMemoriesFromState,
} from "@/views/DataExplorerApp/DataExplorerStateManager/dataExplorerStateHelpers";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { DataExplorerAppState } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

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
    if (typeof target !== "string") {
      return makeStateFromPluginVizConfig({ state, pluginVizConfig: target });
    }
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
   */
  syncVizFromQueryResult: (
    state: DataExplorerAppState,
    columns: readonly QueryResult.ColumnWithId[],
  ): DataExplorerAppState => {
    const { pendingUrlVizConfig } = state;
    const nextVizConfig = AvaVizConfigs.hydrateFromQueryResult(
      pendingUrlVizConfig
        ? AvaVizConfigs.makeFromUiVizConfig({
            config: pendingUrlVizConfig,
            columns: columns,
          }).config
        : state.vizConfig,
      columns,
    );

    const columnsChanged = !isSameColumnSchema({
      previousColumns: state.lastResultColumns,
      currentColumns: columns,
    });
    const vizConfigChanged = !AvaVizConfigs.isEqual(
      nextVizConfig,
      state.vizConfig,
    );

    if (!columnsChanged && !vizConfigChanged && !pendingUrlVizConfig) {
      return state;
    }

    return {
      ...state,
      ...(vizConfigChanged ? { vizConfig: nextVizConfig } : {}),
      ...(columnsChanged ? { lastResultColumns: columns } : {}),
      pendingUrlVizConfig: undefined,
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
    const vizConfig = AvaVizConfigs.remapProvisionalColumnIds({
      config: state.vizConfig,
      previous: previous,
      current: columnBindings,
    });
    const vizConfigMemory = Object.fromEntries(
      Object.entries(state.vizConfigMemory).map(([type, config]) => {
        return [
          type,
          AvaVizConfigs.remapProvisionalColumnIds({
            config: config,
            previous: previous,
            current: columnBindings,
          }),
        ];
      }),
    ) as Partial<AvaVizConfig.Registry>;
    const pluginVizConfigMemory = makePluginVizConfigMemoryFromBindings({
      memory: state.pluginVizConfigMemory,
      previous: previous,
      current: columnBindings,
    });
    return {
      ...state,
      columnBindings,
      vizConfig,
      vizConfigMemory,
      pluginVizConfigMemory,
    };
  },

  /** Applies an explicit chart edit, replacing any URL-restored chart. */
  setVizConfig: (
    state: DataExplorerAppState,
    vizConfig: AvaVizConfig.T,
  ): DataExplorerAppState => {
    // fill in the defaults
    return {
      ...setValue(state, "vizConfig", vizConfig),
      pendingUrlVizConfig: undefined,
    };
  },
};
