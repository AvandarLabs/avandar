import { setValue } from "@avandar/utils";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import {
  isSameColumnSchema,
  isVizConfigSatisfiedByColumns,
  makePluginVizConfigMemoryFromBindings,
  makeStateFromPluginVizConfig,
  makeVizConfigMemoriesFromState,
} from "@/views/DataExplorerApp/DataExplorerStateManager/dataExplorerStateHelpers";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { QueryResultColumnBindingRegistry } from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { UiVizConfig } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { DataExplorerAppState } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

function _reconcilePendingChatViz(
  options: Readonly<{
    pendingChatViz: NonNullable<DataExplorerAppState["pendingChatViz"]>;
    vizConfig: AvaVizConfig.T;
    columns: readonly QueryResult.ColumnWithId[];
  }>,
): { vizConfig: AvaVizConfig.T; shouldRememberOutgoing: boolean } {
  const { pendingChatViz, vizConfig, columns } = options;
  if (pendingChatViz.kind === "keepOrTable") {
    if (
      vizConfig.vizType !== "table" &&
      !isVizConfigSatisfiedByColumns({ config: vizConfig, columns })
    ) {
      return { vizConfig: { vizType: "table" }, shouldRememberOutgoing: true };
    }
    return {
      vizConfig: AvaVizConfigs.hydrateFromQueryResult(vizConfig, columns),
      shouldRememberOutgoing: false,
    };
  }
  const targetType = pendingChatViz.vizType;
  const isSameType = vizConfig.vizType === targetType;
  const hasMissingColumns =
    isSameType &&
    AvaVizConfigs.toUiVizConfig({ config: vizConfig, columns }).issues.length >
      0;
  const baseConfig =
    isSameType && !hasMissingColumns
      ? vizConfig
      : AvaVizConfigs.makeEmptyConfig(targetType);
  return {
    vizConfig: AvaVizConfigs.hydrateFromQueryResult(baseConfig, columns),
    shouldRememberOutgoing: !isSameType,
  };
}

function _reconcileVizForQueryResult(
  options: Readonly<{
    state: DataExplorerAppState;
    columns: readonly QueryResult.ColumnWithId[];
  }>,
): { vizConfig: AvaVizConfig.T; shouldRememberOutgoing: boolean } {
  const { state, columns } = options;
  if (state.pendingUrlVizConfig) {
    const bound = AvaVizConfigs.makeFromUiVizConfig({
      config: state.pendingUrlVizConfig,
      columns,
    }).config;
    return {
      vizConfig: AvaVizConfigs.hydrateFromQueryResult(bound, columns),
      shouldRememberOutgoing: false,
    };
  }
  if (state.pendingChatViz) {
    return _reconcilePendingChatViz({
      pendingChatViz: state.pendingChatViz,
      vizConfig: state.vizConfig,
      columns,
    });
  }
  return {
    vizConfig: AvaVizConfigs.hydrateFromQueryResult(state.vizConfig, columns),
    shouldRememberOutgoing: false,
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
    if (typeof target !== "string") {
      return makeStateFromPluginVizConfig({ state, pluginVizConfig: target });
    }
    const { vizConfig, query, vizConfigMemory, lastResultColumns } = state;

    // A bare "plugin" type names no plugin chart type, so there is nothing
    // to activate.
    if (target === "plugin") {
      return state;
    }
    if (vizConfig.vizType === target) {
      return state.pendingChatViz === undefined
        ? state
        : { ...state, pendingChatViz: undefined };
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
      pendingChatViz: undefined,
    };
  },

  /**
   * Marks the visualization reconciliation policy for an incoming chat query.
   * Omitting `chartType` keeps the active chart only if the new result's
   * columns satisfy it. Otherwise the explorer falls back to `table`.
   * Passing a chart type activates it and re-hydrates cleanly if the new
   * result breaks stale column IDs.
   */
  prepareVizForChatQuery: (
    state: DataExplorerAppState,
    chartType: AvaVizConfig.BuiltInType | undefined,
  ): DataExplorerAppState => {
    if (chartType === undefined) {
      return {
        ...state,
        pendingChatViz: { kind: "keepOrTable" },
        pendingUrlVizConfig: undefined,
      };
    }
    const switchedState = DataExplorerVizActions.setActiveVizType(
      state,
      chartType,
    );
    if (chartType === "table") {
      return {
        ...switchedState,
        pendingChatViz: undefined,
        pendingUrlVizConfig: undefined,
      };
    }
    return {
      ...switchedState,
      pendingChatViz: { kind: "chart", vizType: chartType },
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
      pendingChatViz: undefined,
    };
  },

  /**
   * Seeds unconfigured slots from the result's columns and preserves owned
   * selections while their `QueryResult` column is unavailable. A chart
   * config restored from the URL is first bound to these columns by
   * `QueryResult` column name, and a pending chat query falls back to `table`
   * or re-hydrates when its columns break the active chart.
   */
  syncVizFromQueryResult: (
    state: DataExplorerAppState,
    columns: readonly QueryResult.ColumnWithId[],
  ): DataExplorerAppState => {
    const { pendingUrlVizConfig, pendingChatViz } = state;
    const { vizConfig: nextVizConfig, shouldRememberOutgoing } =
      _reconcileVizForQueryResult({ state, columns });

    const columnsChanged = !isSameColumnSchema({
      previousColumns: state.lastResultColumns,
      currentColumns: columns,
    });
    const vizConfigChanged = !AvaVizConfigs.isEqual(
      nextVizConfig,
      state.vizConfig,
    );

    if (
      !columnsChanged &&
      !vizConfigChanged &&
      !pendingUrlVizConfig &&
      !pendingChatViz
    ) {
      return state;
    }

    return {
      ...state,
      ...(shouldRememberOutgoing ? makeVizConfigMemoriesFromState(state) : {}),
      ...(vizConfigChanged ? { vizConfig: nextVizConfig } : {}),
      ...(columnsChanged ? { lastResultColumns: columns } : {}),
      pendingUrlVizConfig: undefined,
      pendingChatViz: undefined,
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
      pendingChatViz: undefined,
    };
  },
};
