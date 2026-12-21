import { useCallback, useEffect, useMemo, useRef } from "react";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { makeProjectionDescriptorsFromStructuredQuery } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromStructuredQuery/makeProjectionDescriptorsFromStructuredQuery";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { NuxEvents } from "@/components/Nux/NuxEvents/NuxEvents";
import { NuxStepFactsStore } from "@/components/Nux/NuxTour/NuxStepFactsStore/NuxStepFactsStore";
import { getDateColumns } from "@/components/VisualizationContainer/getDateColumns";
import { useCategorySplitChartInput } from "@/components/VisualizationContainer/useCategorySplitChartInput/useCategorySplitChartInput";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { DataExplorerSessionKeys } from "@/views/DataExplorerApp/DataExplorerSessionKeys";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import { EMPTY_EXPLORER_URL_SEARCH } from "@/views/DataExplorerApp/DataExplorerUrlState";
import { formatOfflineQueryError } from "@/views/DataExplorerApp/formatOfflineQueryError/formatOfflineQueryError";
import { selectSqlToExecute } from "@/views/DataExplorerApp/selectSqlToExecute/selectSqlToExecute";
import { useDataExplorerPluginBridge } from "@/views/DataExplorerApp/useDataExplorerPluginBridge/useDataExplorerPluginBridge";
import { useDataExplorerPluginContext } from "@/views/DataExplorerApp/useDataExplorerPluginContext/useDataExplorerPluginContext";
import { useDataExplorerUrlSync } from "@/views/DataExplorerApp/useDataExplorerUrlSync";
import { useDataQuery } from "@/views/DataExplorerApp/useDataQuery/useDataQuery";
import { useExplorerColumnCodes } from "@/views/DataExplorerApp/useExplorerColumnCodes/useExplorerColumnCodes";
import { useQueryResultColumnBindings } from "@/views/DataExplorerApp/useQueryResultColumnBindings/useQueryResultColumnBindings";
import { useSyncLargeDatasetAutoLimit } from "@/views/DataExplorerApp/useSyncLargeDatasetAutoLimit/useSyncLargeDatasetAutoLimit";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { UnknownDataFrame } from "@avandar/utils";

/** Stable stand-ins before a result arrives, so memoized values hold. */
const NO_COLUMNS: readonly QueryResult.ColumnWithId[] = [];
const NO_ROWS: UnknownDataFrame = [];

function useAutoOpenChatPanel(): void {
  const [, chatPanelDispatch] = ChatPanelStateManager.useContext();
  useEffect(
    function openChatPanelOnMount() {
      const alreadyOpened = sessionStorage.getItem(
        DataExplorerSessionKeys.aiPanelAutoOpened,
      );
      if (!alreadyOpened) {
        chatPanelDispatch.open();
        sessionStorage.setItem(
          DataExplorerSessionKeys.aiPanelAutoOpened,
          "true",
        );
      }
    },
    [chatPanelDispatch],
  );
}

function useSyncLastQueryError(
  dataQuery: ReturnType<typeof useDataQuery>[2],
): void {
  const { lastQueryError, pendingChatQuery } =
    DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();
  useEffect(
    function syncLastQueryError() {
      const message = dataQuery.isError
        ? (formatOfflineQueryError(dataQuery.error) ?? dataQuery.error.message)
        : undefined;
      if (
        message !== lastQueryError ||
        (pendingChatQuery && dataQuery.isError)
      ) {
        dispatch.setLastQueryError(message);
      }
    },
    [
      dataQuery.isError,
      dataQuery.error,
      lastQueryError,
      pendingChatQuery,
      dispatch,
    ],
  );
}

function useAnnounceSettledQuery(params: {
  dataQuery: ReturnType<typeof useDataQuery>[2];
  isLoadingResults: boolean;
  queryResults: ReturnType<typeof useDataQuery>[0];
}): void {
  const { queryTrigger } = DataExplorerStateManager.useState();
  const { dataQuery, isLoadingResults, queryResults } = params;
  const announcedQueryAtRef = useRef<number | undefined>(undefined);

  useEffect(
    function announceSettledQuery() {
      if (
        isLoadingResults ||
        !dataQuery.isSuccess ||
        dataQuery.isError ||
        announcedQueryAtRef.current === dataQuery.dataUpdatedAt
      ) {
        return;
      }
      announcedQueryAtRef.current = dataQuery.dataUpdatedAt;
      NuxEvents.emit("query.succeeded", {
        trigger: queryTrigger,
        rowCount: queryResults?.data?.length ?? 0,
      });
    },
    [
      isLoadingResults,
      dataQuery.isSuccess,
      dataQuery.isError,
      dataQuery.dataUpdatedAt,
      queryResults,
      queryTrigger,
    ],
  );
}

function _buildExplorerProjections(params: {
  isStructuredQueryInSync: boolean;
  query: ReturnType<typeof DataExplorerStateManager.useState>["query"];
  savableSql: string | undefined;
  resultColumns: readonly QueryResult.Column[] | undefined;
}): ReturnType<typeof makeProjectionDescriptorsFromSql> {
  const structured = params.isStructuredQueryInSync
    ? makeProjectionDescriptorsFromStructuredQuery(params.query)
    : [];
  return structured.length
    ? structured
    : makeProjectionDescriptorsFromSql({
        sql: params.savableSql ?? "",
        columns: params.resultColumns ?? [],
      });
}

function useSyncColumnBindingsToState({
  schema,
  isLoadingResults,
}: {
  schema: ReturnType<typeof useQueryResultColumnBindings>;
  isLoadingResults: boolean;
}): void {
  const state = DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();
  useEffect(
    function synchronizeQueryResultColumnBindings() {
      if (schema && !isLoadingResults) {
        // Bindings first: they move the chart off provisional column IDs, and
        // the sync then judges a chat answer's chart by the IDs it ends on.
        if (schema.registry !== state.columnBindings) {
          dispatch.setColumnBindings(schema.registry);
        }
        dispatch.syncVizFromQueryResult(schema.columns);
      }
    },
    [
      schema,
      isLoadingResults,
      dispatch,
      state.columnBindings,
      state.pendingChatQuery,
      state.vizConfig.vizType,
    ],
  );
}

function useExplorerColumnSchema(params: {
  savableSql: string | undefined;
  isLoadingResults: boolean;
  queryResults: ReturnType<typeof useDataQuery>[0];
}): Pick<DataExplorerSession, "queryResultColumns" | "columnCodes"> {
  const state = DataExplorerStateManager.useState();
  const workspace = useCurrentWorkspace();
  const { savableSql, isLoadingResults, queryResults } = params;

  const columnBindingScope = useRef(crypto.randomUUID());
  const projections = useMemo(() => {
    return _buildExplorerProjections({
      isStructuredQueryInSync: state.isStructuredQueryInSync,
      query: state.query,
      savableSql,
      resultColumns: queryResults?.columns,
    });
  }, [
    state.isStructuredQueryInSync,
    state.query,
    savableSql,
    queryResults?.columns,
  ]);

  const columnCodes = useExplorerColumnCodes(
    projections,
    queryResults?.columns,
  );
  const schema = useQueryResultColumnBindings({
    scopeKey: `${workspace.id}:${columnBindingScope.current}`,
    sqlKey: savableSql ?? "",
    resultSqlKey: queryResults?.executedSql,
    result: isLoadingResults ? undefined : queryResults,
    projections,
    initialRegistry: state.columnBindings,
  });
  useSyncColumnBindingsToState({ schema, isLoadingResults });

  return { queryResultColumns: schema?.columns ?? NO_COLUMNS, columnCodes };
}

function useExplorerNuxFacts({
  rowCount,
  savableSql,
}: {
  rowCount: number;
  savableSql: string | undefined;
}): void {
  useEffect(
    function publishExplorerQueryResultsForNux() {
      NuxStepFactsStore.setExplorerHasQueryResults(
        rowCount > 0 && savableSql !== undefined,
      );
    },
    [rowCount, savableSql],
  );
  useEffect(function clearExplorerQueryResultsForNuxOnUnmount() {
    return () => {
      NuxStepFactsStore.setExplorerHasQueryResults(false);
    };
  }, []);
}

function useExplorerQueryRun(): Pick<
  DataExplorerSession,
  "queryResults" | "isLoadingResults"
> {
  const state = DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();
  const workspace = useCurrentWorkspace();
  const applyLargeDatasetAutoLimit = useCallback(
    (limit: number) => {
      if (state.query.limit !== limit) {
        dispatch.setLimit(limit);
      }
    },
    [dispatch, state.query.limit],
  );
  useSyncLargeDatasetAutoLimit({
    query: state.query,
    rawSql: state.rawSql,
    onApplyAutoLimit: applyLargeDatasetAutoLimit,
  });
  const [queryResults, isLoadingResults, dataQuery] = useDataQuery({
    query: state.query,
    rawSql: state.rawSql,
    isStructuredQueryInSync: state.isStructuredQueryInSync,
    auth: "workspace",
    workspaceId: workspace.id,
    analyticsSurface: "data_explorer",
    analyticsTrigger: state.queryTrigger,
  });
  useSyncLastQueryError(dataQuery);
  useAnnounceSettledQuery({ dataQuery, isLoadingResults, queryResults });
  return { queryResults, isLoadingResults };
}

function useExplorerPresentation(params: {
  queryResults: ReturnType<typeof useDataQuery>[0];
  isLoadingResults: boolean;
  queryResultColumns: readonly QueryResult.ColumnWithId[];
  savableSql: string | undefined;
}): Pick<
  DataExplorerSession,
  | "queryResultData"
  | "pluginContext"
  | "pluginBridge"
  | "dateColumns"
  | "chartInput"
> {
  const { vizConfig } = DataExplorerStateManager.useState();
  const { queryResults, isLoadingResults, queryResultColumns, savableSql } =
    params;
  const queryResultData = queryResults?.data ?? NO_ROWS;
  const pluginContext = useDataExplorerPluginContext({
    queryResults,
    isLoadingResults,
  });
  const pluginBridge = useDataExplorerPluginBridge({
    executedSql: isLoadingResults ? undefined : queryResults?.executedSql,
  });
  const dateColumns = useMemo(() => {
    return getDateColumns(queryResultColumns, queryResultData);
  }, [queryResultColumns, queryResultData]);
  const chartInput = useCategorySplitChartInput({
    columns: queryResultColumns,
    data: queryResultData,
    dateColumns,
    vizConfig,
  });
  useExplorerNuxFacts({ rowCount: queryResultData.length, savableSql });
  return {
    queryResultData,
    pluginContext,
    pluginBridge,
    dateColumns,
    chartInput,
  };
}

/** Derived state, query results, and handlers for a Data Explorer session. */
export type DataExplorerSession = {
  state: ReturnType<typeof DataExplorerStateManager.useState>;
  workspace: ReturnType<typeof useCurrentWorkspace>;
  queryResults: ReturnType<typeof useDataQuery>[0];
  isLoadingResults: boolean;
  savableSql: string | undefined;
  queryResultColumns: readonly QueryResult.ColumnWithId[];
  queryResultData: UnknownDataFrame;
  columnCodes: ReturnType<typeof useExplorerColumnCodes>;
  dateColumns: ReadonlySet<string>;
  chartInput: ReturnType<typeof useCategorySplitChartInput>;
  pluginContext: ReturnType<typeof useDataExplorerPluginContext>;
  pluginBridge: ReturnType<typeof useDataExplorerPluginBridge>;
  onReset: () => void;
  onOpenDataset: (info: OpenDatasetInfo, rawSql: string) => void;
};

/** Coordinates Data Explorer querying, URL sync, bindings, and plugins. */
export function useDataExplorerSession(options: {
  urlSearch: DataExplorerUrlSearch;
  navigate: Parameters<typeof useDataExplorerUrlSync>[0]["navigate"];
}): DataExplorerSession {
  const state = DataExplorerStateManager.useState();
  const dispatch = DataExplorerStateManager.useDispatch();

  useDataExplorerUrlSync(options);
  useAutoOpenChatPanel();
  const { queryResults, isLoadingResults } = useExplorerQueryRun();

  // The SQL behind whatever is currently on screen, whether it came from the
  // chat panel, the SQL editor, or the guided query builder.
  const savableSql = selectSqlToExecute({
    rawSql: state.rawSql,
    isStructuredQueryInSync: state.isStructuredQueryInSync,
    executionQuery: state.query,
  });
  const { queryResultColumns, columnCodes } = useExplorerColumnSchema({
    savableSql,
    isLoadingResults,
    queryResults,
  });
  const presentation = useExplorerPresentation({
    queryResults,
    isLoadingResults,
    queryResultColumns,
    savableSql,
  });

  return {
    state,
    workspace: useCurrentWorkspace(),
    queryResults,
    isLoadingResults,
    savableSql,
    queryResultColumns,
    columnCodes,
    ...presentation,
    onReset: (): void => {
      dispatch.resetState();
      options.navigate({ search: EMPTY_EXPLORER_URL_SEARCH, replace: true });
    },
    onOpenDataset: (info: OpenDatasetInfo, rawSql: string): void => {
      dispatch.setQueryTrigger("dataset_opened");
      dispatch.setRawSql(rawSql);
      dispatch.setOpenDataset(info);
    },
  };
}
