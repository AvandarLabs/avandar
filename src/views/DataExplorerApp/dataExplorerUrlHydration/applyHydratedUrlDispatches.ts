import { sqlToStructuredQuery } from "$/models/queries/StructuredQuery/sqlToStructuredQuery/sqlToStructuredQuery";
import { getRestoredColumnsFromUrl } from "@/views/DataExplorerApp/getRestoredColumnsFromUrl/getRestoredColumnsFromUrl";
import { buildDataSourceCommitOptions } from "@/views/DataExplorerApp/makeExecutableQueryFromManualQuery/makeExecutableQueryFromManualQuery";
import { buildSqlMappingDatasets } from "@/views/DataExplorerApp/QueryForm/buildSqlMappingDatasets";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { QueryDataSource } from "$/models/queries/QueryDataSource/QueryDataSource";
import type { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { ParsedUrlState } from "@/views/DataExplorerApp/DataExplorerUrlState";

/** Dispatch action map returned by `DataExplorerStateManager.useDispatch`. */
export type DataExplorerDispatch = ReturnType<
  typeof DataExplorerStateManager.useDispatch
>;

/** Loaded datasets, columns, and attributes needed to hydrate URL state. */
export type UrlSyncSourceData = {
  datasets: Dataset.T[] | undefined;
  allDatasetColumns: DatasetColumn.T[] | undefined;
  restoredDataSource: QueryDataSource.T | undefined;
  isDatasetSource: boolean;
  needsColumns: boolean;
  datasetColumns: DatasetColumn.T[] | undefined;
  conceptAttributes: ConceptAttribute.T[] | undefined;
  sqlMappingMetadataLoaded: boolean;
};

function _dispatchRestoredColumns(params: {
  urlState: ParsedUrlState;
  sources: UrlSyncSourceData;
  dispatch: DataExplorerDispatch;
}): void {
  const { urlState, sources, dispatch } = params;
  const restoredCols = getRestoredColumnsFromUrl({
    colNames: urlState.colNames,
    datasetColumns: sources.datasetColumns,
    conceptAttributes: sources.conceptAttributes,
    conceptId:
      sources.restoredDataSource?.__type === "Concept"
        ? sources.restoredDataSource.id
        : undefined,
  });
  if (restoredCols.length === 0) {
    return;
  }
  dispatch.setColumns(restoredCols);
  if (urlState.aggregations) {
    restoredCols.forEach((col) => {
      const agg = urlState.aggregations?.[col.baseColumn.name];
      if (agg) {
        dispatch.setColumnAggregation({ columnId: col.id, aggregation: agg });
      }
    });
  }
  if (urlState.orderByColName) {
    const orderCol = restoredCols.find((col) => {
      return col.baseColumn.name === urlState.orderByColName;
    });
    if (orderCol) {
      dispatch.setOrderByColumn(orderCol.id);
      if (urlState.orderDir) {
        dispatch.setOrderByDirection(urlState.orderDir);
      }
    }
  }
}

type DispatchRestoredRawSqlOptions = {
  rawSql: string;
  previousQuery: StructuredQuery.Partial;
  sources: UrlSyncSourceData;
  dispatch: DataExplorerDispatch;
};

function _dispatchRestoredRawSql(params: DispatchRestoredRawSqlOptions): void {
  const { rawSql, previousQuery, sources, dispatch } = params;
  dispatch.setRawSql(rawSql);
  const mapping = sqlToStructuredQuery({
    sql: rawSql,
    previousQuery,
    sourceColumns: previousQuery.sourceColumns,
    datasets: buildSqlMappingDatasets(
      sources.datasets ?? [],
      sources.allDatasetColumns ?? [],
    ),
  });
  dispatch.applySqlMapping({
    query: mapping.query,
    isFullyMapped: mapping.isFullyMapped,
    unmappedReasons: mapping.unmappedReasons,
  });
}

type ApplyHydratedUrlDispatchesOptions = {
  urlState: ParsedUrlState;
  sources: UrlSyncSourceData;
  previousQuery: StructuredQuery.Partial;
  commitOptions: { limit?: number } | undefined;
  dispatch: DataExplorerDispatch;
};

function _applyHydratedUrlDispatches(
  params: ApplyHydratedUrlDispatchesOptions,
): void {
  const { urlState, sources, previousQuery, commitOptions, dispatch } = params;
  const restoreStructuredFromUrl = !urlState.rawSql;

  if (restoreStructuredFromUrl && sources.restoredDataSource) {
    dispatch.setDataSource({
      dataSource: sources.restoredDataSource,
      options: commitOptions,
    });
  }
  if (
    restoreStructuredFromUrl &&
    sources.needsColumns &&
    (sources.datasetColumns ?? sources.conceptAttributes)
  ) {
    _dispatchRestoredColumns({ urlState, sources, dispatch });
  }
  if (urlState.rawSql) {
    _dispatchRestoredRawSql({
      rawSql: urlState.rawSql,
      previousQuery,
      sources,
      dispatch,
    });
  }
  if (urlState.openDataset) {
    dispatch.setOpenDataset(urlState.openDataset);
  }
  // Restore viz config last so it replaces the defaults that setColumns seeded.
  if (urlState.vizConfig) {
    dispatch.restoreVizConfigFromUrl(urlState.vizConfig);
  }
  // Stamped last synchronously so React coalesces all dispatches into one
  // render and no query observes an intermediate `structured_change` trigger.
  dispatch.setQueryTrigger("url_hydration");
}

type RunAsyncUrlHydrationOptions = {
  urlState: ParsedUrlState;
  sources: UrlSyncSourceData;
  previousQuery: StructuredQuery.Partial;
  workspaceId: Workspace.Id;
  dispatch: DataExplorerDispatch;
  isEffectActive: () => boolean;
  onHydrated: () => void;
};

/**
 * Resolves any large-dataset row-count limit for a URL-hydrated structured
 * query and applies all URL hydration dispatches in one synchronous batch.
 */
export async function runAsyncUrlHydration(
  params: RunAsyncUrlHydrationOptions,
): Promise<void> {
  const { urlState, sources, previousQuery, workspaceId } = params;
  const shouldResolveLimit =
    !urlState.rawSql &&
    Boolean(sources.restoredDataSource) &&
    sources.isDatasetSource;
  // react-doctor-disable-next-line
  const commitOptions =
    shouldResolveLimit && sources.restoredDataSource
      ? await buildDataSourceCommitOptions({
          dataSource: sources.restoredDataSource,
          query: previousQuery,
          workspaceId,
        })
      : undefined;
  if (!params.isEffectActive()) {
    return;
  }
  _applyHydratedUrlDispatches({
    urlState,
    sources,
    previousQuery,
    commitOptions,
    dispatch: params.dispatch,
  });
  params.onHydrated();
}
