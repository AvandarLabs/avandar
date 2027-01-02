import { Model } from "@avandar/models";
import { setValue } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import { INITIAL_DATA_EXPLORER_STATE } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import { applyQueryChange } from "@/views/DataExplorerApp/DataExplorerStateManager/dataExplorerStateHelpers";
import { DataExplorerSourceActions } from "./DataExplorerSourceActions";
import { DataExplorerVizActions } from "./DataExplorerVizActions";
import type { UserQueryAnalyticsTrigger } from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { QueryAggregationType } from "$/models/queries/QueryAggregationType/QueryAggregationType";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { SqlFailedMappingReason } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/SqlFailedMappingReason.types";
import type {
  DataExplorerAppState,
  DerivedColumnsSnapshot,
  OpenDatasetInfo,
} from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

// Re-exported INITIAL_DATA_EXPLORER_STATE lives in
// DataExplorerAppState.types.ts so other consumers can import it without
// pulling in the full state manager.
const initialDataExplorerState: DataExplorerAppState =
  INITIAL_DATA_EXPLORER_STATE;

/** Clears the SQL. The form is then trivially in sync: both are empty. */
function _clearRawSql(state: DataExplorerAppState): DataExplorerAppState {
  return {
    ...state,
    rawSql: undefined,
    pendingChatQuery: undefined,
    isStructuredQueryInSync: true,
    sqlSyncWarnings: [],
  };
}

/**
 * This store is used to manage the state of the Data Explorer app.
 *
 * This store is used at the WorkspaceLayout level therefore it is reachable
 * from any app view in the workspace.
 */
export const DataExplorerStateManager = createAppStateManager({
  name: "DataExplorer",
  initialState: initialDataExplorerState,
  actions: {
    ...DataExplorerSourceActions,

    /** Set the aggregation for a specific column */
    setColumnAggregation: (
      state: DataExplorerAppState,
      payload: {
        columnId: QueryColumn.Id;
        aggregation: QueryAggregationType.T;
      },
    ) => {
      const { query, vizConfig } = state;
      const { queryColumns, aggregations } = query;
      const { columnId, aggregation } = payload;
      const newQueryColumns = queryColumns.map((col) => {
        if (col.id === columnId && col.aggregation !== aggregation) {
          return { ...col, aggregation };
        }
        return col;
      });
      const newAggregations = {
        ...aggregations,
        [columnId]: aggregation,
      };
      const newQuery = {
        ...query,
        queryColumns: newQueryColumns,
        aggregations: newAggregations,
      } as StructuredQuery.Partial;
      const newVizConfig = AvaVizConfigs.hydrateFromQuery(vizConfig, newQuery);
      const updatedState = applyQueryChange({ state, newQuery });
      return { ...updatedState, vizConfig: newVizConfig };
    },

    /** Set the column that we are ordering by. */
    setOrderByColumn: (
      state: DataExplorerAppState,
      columnId: QueryColumn.Id | undefined,
    ) => {
      const newQuery = {
        ...state.query,
        orderByColumn: columnId,
      } as StructuredQuery.Partial;
      return applyQueryChange({ state, newQuery });
    },

    /** Set the direction that we are ordering by. */
    setOrderByDirection: (
      state: DataExplorerAppState,
      direction: StructuredQuery.OrderByDirection | undefined,
    ) => {
      const newQuery = {
        ...state.query,
        orderByDirection: direction,
      } as StructuredQuery.Partial;
      return applyQueryChange({ state, newQuery });
    },

    /** Set the LIMIT clause for the query. */
    setLimit: (state: DataExplorerAppState, limit: number | undefined) => {
      const newQuery = {
        ...state.query,
        limit,
      } as StructuredQuery.Partial;
      return applyQueryChange({ state, newQuery });
    },

    /**
     * Set the recursive filter tree on the structured query, which also
     * regenerates the raw SQL via knex.
     */
    setFilters: (
      state: DataExplorerAppState,
      filters: StructuredQuery.FilterGroup,
    ) => {
      const newQuery = {
        ...state.query,
        filters,
      } as StructuredQuery.Partial;
      return applyQueryChange({ state, newQuery });
    },

    /**
     * Apply the output of `sqlToStructuredQuery` to state: replace the
     * structured form with the parsed query, leave the raw SQL untouched,
     * and record whether the mapping was lossy.
     */
    applySqlMapping: (
      state: DataExplorerAppState,
      payload: {
        query: StructuredQuery.Partial;
        isFullyMapped: boolean;
        unmappedReasons: readonly SqlFailedMappingReason[];
      },
    ): DataExplorerAppState => {
      return {
        ...state,
        query: payload.query,
        sourceCatalog: payload.query.sourceColumns
          ? {
              sourceKey: payload.query.dataSource
                ? Model.getTypedId(payload.query.dataSource)
                : undefined,
              status: "ready",
              columns: payload.query.sourceColumns,
            }
          : state.sourceCatalog,
        isStructuredQueryInSync: payload.isFullyMapped,
        sqlSyncWarnings: payload.unmappedReasons,
      };
    },

    /** Reset the filter tree to the empty group. */
    clearFilters: (state: DataExplorerAppState): DataExplorerAppState => {
      const newQuery = {
        ...state.query,
        filters: StructuredQuery.EMPTY_FILTER,
      } as StructuredQuery.Partial;
      return applyQueryChange({ state, newQuery });
    },

    ...DataExplorerVizActions,

    setRawSql: (state: DataExplorerAppState, rawSql: string | undefined) => {
      if (rawSql === undefined || rawSql === "") {
        return _clearRawSql(state);
      }
      // Setting raw SQL via this action does not run the parser; the parser
      // is wired up in the SQL view because it needs dataset metadata. Mark
      // the form as potentially out of sync so the UI can surface that.
      return {
        ...state,
        rawSql: rawSql,
        pendingChatQuery: undefined,
        lastResultColumns: undefined,
        isStructuredQueryInSync: false,
        sqlSyncWarnings: state.sqlSyncWarnings,
      };
    },

    /**
     * Closes a dataset that was deleted, and clears its query. Does nothing if
     * it is no longer the open one, so that the person keeps the query they
     * moved on to while the delete was being confirmed or was running.
     */
    closeDeletedDataset: (
      state: DataExplorerAppState,
      datasetId: OpenDatasetInfo["datasetId"],
    ): DataExplorerAppState => {
      if (state.openDataset?.datasetId !== datasetId) {
        return state;
      }
      return {
        ..._clearRawSql(state),
        queryTrigger: "structured_change",
        openDataset: undefined,
      };
    },

    /**
     * Runs the SQL a plugin command built to add derived columns to the
     * current result. Keeps the chart, and moves the column bindings to the
     * new SQL so the columns it passes through keep their IDs. Does not parse
     * the SQL, so the structured query stays as it was, out of sync.
     */
    applyDerivedColumnsSql: (
      state: DataExplorerAppState,
      sql: string,
    ): DataExplorerAppState => {
      const { columnBindings } = state;
      return {
        ...state,
        rawSql: sql,
        pendingChatQuery: undefined,
        queryTrigger: "plugin_command",
        isStructuredQueryInSync: false,
        lastResultColumns: undefined,
        pendingUrlVizConfig: undefined,
        nlPrompt: undefined,
        columnBindings: columnBindings
          ? { ...columnBindings, sqlKey: normalizeSqlForSubquery(sql) }
          : undefined,
      };
    },

    /**
     * Puts back what `applyDerivedColumnsSql` replaced, from a snapshot taken
     * before it ran, and runs that query again. Used by the Undo action of the
     * derived columns notification.
     */
    restoreDerivedColumnsSnapshot: (
      state: DataExplorerAppState,
      snapshot: DerivedColumnsSnapshot,
    ): DataExplorerAppState => {
      return {
        ...state,
        ...snapshot,
        pendingChatQuery: undefined,
        queryTrigger: "plugin_command",
        lastResultColumns: undefined,
        pendingUrlVizConfig: undefined,
      };
    },

    /**
     * Mark the sync flag without changing any other state. Used by
     * components that have just refreshed the structured form from SQL.
     */
    setSqlSyncState: (
      state: DataExplorerAppState,
      payload: {
        isStructuredQueryInSync: boolean;
        sqlSyncWarnings: readonly SqlFailedMappingReason[];
      },
    ): DataExplorerAppState => {
      return {
        ...state,
        isStructuredQueryInSync: payload.isStructuredQueryInSync,
        sqlSyncWarnings: payload.sqlSyncWarnings,
      };
    },

    /**
     * Record the natural-language prompt that produced the current `rawSql`.
     * Used by the "Save to dashboard" flow to seed the DataViz block's
     * `nlQuery.prompt` so the saved block renders identically to one created
     * inside the dashboard editor.
     */
    setNlPrompt: (
      state: DataExplorerAppState,
      nlPrompt: string | undefined,
    ) => {
      return setValue(state, "nlPrompt", nlPrompt);
    },

    /**
     * Set (or clear) the currently open saved dataset. Pass `undefined` to
     * indicate no dataset is open.
     */
    setOpenDataset: (
      state: DataExplorerAppState,
      openDataset: OpenDatasetInfo | undefined,
    ): DataExplorerAppState => {
      return { ...state, openDataset };
    },

    /**
     * Record the stored query of the open dataset as a save returned it. The
     * next save is then compared with it. Does nothing if another dataset was
     * opened while the save was running.
     */
    setSeenVirtualDataset: (
      state: DataExplorerAppState,
      seenVirtualDataset: VirtualDataset.T,
    ): DataExplorerAppState => {
      const { openDataset } = state;
      return openDataset?.virtualDatasetId === seenVirtualDataset.id
        ? { ...state, openDataset: { ...openDataset, seenVirtualDataset } }
        : state;
    },

    /**
     * Record the runtime error message from the most recent query attempt, or
     * clear it by passing `undefined`. The chat panel reads this so it can
     * surface a one-click "Regenerate with the error" action when the
     * auto-applied SQL fails at runtime.
     */
    setLastQueryError: (
      state: DataExplorerAppState,
      lastQueryError: string | undefined,
    ): DataExplorerAppState => {
      return {
        ...state,
        lastQueryError,
        pendingChatQuery:
          lastQueryError === undefined ? state.pendingChatQuery : undefined,
      };
    },

    /**
     * Record what caused the next query run.
     *
     * The trigger is not part of the query key, so what matters is only that
     * it holds its final value by the end of the synchronous block that
     * changes the query: React coalesces those dispatches into one render, so
     * no intermediate value is ever observed. Origins that only touch
     * `rawSql` stamp immediately before their change. URL hydration stamps
     * last instead, after the manual-form actions it dispatches, because
     * those would otherwise overwrite it.
     */
    setQueryTrigger: (
      state: DataExplorerAppState,
      queryTrigger: UserQueryAnalyticsTrigger,
    ): DataExplorerAppState => {
      return { ...state, queryTrigger };
    },

    /** Reset the Data Explorer to its initial (blank) state. */
    resetState: (): DataExplorerAppState => {
      return initialDataExplorerState;
    },
  },
});
