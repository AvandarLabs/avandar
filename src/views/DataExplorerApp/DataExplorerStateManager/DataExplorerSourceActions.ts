import { Model } from "@avandar/models";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { QueryColumnReconciliation } from "$/models/queries/QueryColumn/QueryColumnReconciliation/QueryColumnReconciliation";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { applyQueryChange } from "@/views/DataExplorerApp/DataExplorerStateManager/dataExplorerStateHelpers";
import { applyDefaultManualQueryLimit } from "@/views/DataExplorerApp/manualQueryLimit/manualQueryLimit";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { DataExplorerAppState } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

function _getQueryFromSourceColumns(options: {
  query: StructuredQuery.Partial;
  columns: readonly QueryColumn.T[];
}): StructuredQuery.Partial {
  const { query, columns } = options;
  const selectedColumns = query.queryColumns.flatMap((selected) => {
    const source = columns.find((column) => {
      return (
        column.baseColumn.__type === selected.baseColumn.__type &&
        column.baseColumn.id === selected.baseColumn.id
      );
    });
    return source
      ? [
          QueryColumn.refreshFromSourceColumn({
            column: selected,
            sourceColumn: source,
          }),
        ]
      : [];
  });
  const reconciled = QueryColumnReconciliation.reconcileSelectedColumns({
    previous: query.queryColumns,
    incoming: selectedColumns,
    aggregations: query.aggregations,
  });
  return {
    ...query,
    sourceColumns: columns,
    queryColumns: reconciled.columns,
    aggregations: reconciled.aggregations,
    orderByColumn: selectedColumns.some((column) => {
      return column.id === query.orderByColumn;
    })
      ? query.orderByColumn
      : undefined,
  };
}
/**
 * The Data Explorer actions that pick the query's data source, take in that
 * source's columns once they load, and set which of them the query selects.
 * Column IDs carry over when the same source's columns reload, so filters
 * and chart settings stay bound to the same columns.
 *
 * Spread into the actions of `DataExplorerStateManager`, its only user.
 */
export const DataExplorerSourceActions = {
  /** Set the data source for the query. */
  setDataSource: (
    state: DataExplorerAppState,
    payload: {
      dataSource: QueryDataSource.T | undefined;
      options?: { limit?: number };
    },
  ): DataExplorerAppState => {
    const { dataSource, options } = payload;
    const sourceKey = dataSource ? Model.getTypedId(dataSource) : undefined;
    const previousKey = state.query.dataSource
      ? Model.getTypedId(state.query.dataSource)
      : undefined;
    const isSameSource =
      sourceKey?.__type === previousKey?.__type &&
      sourceKey?.id === previousKey?.id;
    const newQuery = applyDefaultManualQueryLimit({
      ...state.query,
      ...(!isSameSource
        ? {
            queryColumns: [],
            aggregations: {},
            orderByColumn: undefined,
            sourceColumns: undefined,
          }
        : {}),
      dataSource,
      ...(options?.limit !== undefined ? { limit: options.limit } : {}),
    } as StructuredQuery.Partial);
    const updatedState = applyQueryChange({ state, newQuery });
    return isSameSource
      ? updatedState
      : {
          ...updatedState,
          sourceCatalog: {
            sourceKey,
            status: "loading" as const,
            columns: [],
          },
        };
  },

  /** Accepts source metadata only for the currently selected source. */
  setSourceColumns: (
    state: DataExplorerAppState,
    catalog: NonNullable<DataExplorerAppState["sourceCatalog"]>,
  ): DataExplorerAppState => {
    const sourceKey = state.query.dataSource
      ? Model.getTypedId(state.query.dataSource)
      : undefined;
    if (
      sourceKey?.__type !== catalog.sourceKey?.__type ||
      sourceKey?.id !== catalog.sourceKey?.id
    ) {
      return state;
    }
    if (!sourceKey || catalog.status === "loading") {
      return {
        ...state,
        sourceCatalog: {
          ...catalog,
          columns: state.sourceCatalog?.columns ?? [],
        },
      };
    }
    const columns = QueryColumnReconciliation.reconcileSourceColumns({
      sourceKey,
      previousSourceKey: state.sourceCatalog?.sourceKey ?? sourceKey,
      previous: state.query.sourceColumns ?? state.sourceCatalog?.columns ?? [],
      incoming: catalog.columns,
    });
    const query = _getQueryFromSourceColumns({ query: state.query, columns });
    // Loading the catalog is not an edit. Rewriting chat SQL here would
    // detach the pending answer from the query the chat is waiting for.
    const updatedState =
      state.isStructuredQueryInSync && !state.pendingChatQuery
        ? applyQueryChange({ state, newQuery: query })
        : { ...state, query };
    return {
      ...updatedState,
      queryTrigger: state.queryTrigger,
      sourceCatalog: { ...catalog, columns },
    };
  },

  /** Set the columns for the query. */
  setColumns: (
    state: DataExplorerAppState,
    columns: readonly QueryColumn.T[],
  ): DataExplorerAppState => {
    const { columns: selectedColumns, aggregations } =
      QueryColumnReconciliation.reconcileSelectedColumns({
        previous: state.query.queryColumns,
        incoming: columns,
        aggregations: state.query.aggregations,
      });
    const newQuery = {
      ...state.query,
      queryColumns: selectedColumns,
      aggregations,
      orderByColumn: selectedColumns.some((column) => {
        return column.id === state.query.orderByColumn;
      })
        ? state.query.orderByColumn
        : undefined,
    } as StructuredQuery.Partial;
    const newVizConfig = AvaVizConfigs.hydrateFromQuery(
      state.vizConfig,
      newQuery,
    );
    const updatedState = applyQueryChange({ state, newQuery });
    return { ...updatedState, vizConfig: newVizConfig };
  },
};
