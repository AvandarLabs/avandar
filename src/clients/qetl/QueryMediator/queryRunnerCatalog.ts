import { makeBucketRecord } from "@avandar/utils";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { getNeededColumnsFromQuery } from "@/clients/qetl/QueryMediator/getNeededColumnsFromQuery/getNeededColumnsFromQuery";
import { getParquetColumnNamesFromNeeded } from "@/clients/qetl/QueryMediator/getParquetColumnNamesFromNeeded/getParquetColumnNamesFromNeeded";
import { runWithLeasedScopeGuard } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import type {
  DatasetColumnSource,
  LoadedColumnReplacements,
  NeededColumnsByDatasetId,
  QetlRunnerOptions,
  RunLeasedQueryOptions,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { RetireObsoleteDatasetsOptions } from "@/clients/qetl/QueryMediator/queryScopeGuards";

/** What a query reads from the dataset catalog before it loads relations. */
export type QueryCatalog = Readonly<{
  columns: readonly DatasetColumn.T[] | undefined;
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /** Each virtual dataset's definition, its storage entries' key. */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  locations: DatasetLocationsCatalog;
  ticketsByDatasetId: Readonly<Record<string, LocationReadScopeTicket>>;
}>;

/** The scope a query's leased steps are checked against. */
export type DependencyScopeGuard = RetireObsoleteDatasetsOptions &
  Readonly<{
    ticketsByDatasetId: Readonly<Record<string, LocationReadScopeTicket>>;
  }>;

const EMPTY_QUERY_CATALOG: QueryCatalog = Object.freeze({
  columns: undefined,
  columnReplacements: undefined,
  definitionByDatasetId: Object.freeze({}),
  locations: NO_DATASET_LOCATIONS,
  ticketsByDatasetId: Object.freeze({}),
});

/** Narrows the query's scope tickets to the datasets it actually loads. */
export function buildLeasedScopeGuard(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
    runnerOptions: QetlRunnerOptions;
  }>,
): DependencyScopeGuard {
  const { datasetColumnSource, queryOptions, runnerOptions } = options;
  const rawTickets = queryOptions.locationReadScopeTicketsByDatasetId;
  const ticketsByDatasetId =
    datasetColumnSource === "stored" ||
    queryOptions.queryDependencies.length === 0 ||
    rawTickets === undefined
      ? {}
      : Object.fromEntries(
          queryOptions.queryDependencies.flatMap((datasetId) => {
            const ticket = rawTickets[datasetId];
            return ticket === undefined ? [] : [[datasetId, ticket] as const];
          }),
        );
  return {
    workspaceAuthorization: runnerOptions.workspaceAuthorization,
    ticketsByDatasetId,
    datasetIds: queryOptions.queryDependencies,
    datasetDuckDbLease: queryOptions.datasetDuckDbLease,
  };
}

/**
 * Reads dataset columns once, resolves authorized location settings and found
 * rows, computes column replacements over stored columns, and preserves virtual
 * definitions. Skips all catalog and location work for `stored` sessions and
 * queries with zero dependencies.
 */
export async function readQueryCatalog(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryDependencies: readonly Dataset.Id[];
    scopeGuard: DependencyScopeGuard;
  }>,
): Promise<QueryCatalog> {
  return await runWithLeasedScopeGuard({
    ...options.scopeGuard,
    operation: async () => {
      if (
        options.datasetColumnSource === "stored" ||
        options.queryDependencies.length === 0
      ) {
        return EMPTY_QUERY_CATALOG;
      }
      const [columns, definitionByDatasetId] = await Promise.all([
        CatalogReads.readDatasetColumns(options.queryDependencies),
        getVirtualRelationDefinitions(options.queryDependencies),
      ]);
      const locations = await loadDatasetLocations({
        tickets: options.scopeGuard.ticketsByDatasetId,
        columns,
      });
      const columnReplacements = await loadColumnReplacements(
        options.queryDependencies,
        { columns, locations },
      );
      return {
        columns,
        columnReplacements,
        definitionByDatasetId,
        locations,
        ticketsByDatasetId: options.scopeGuard.ticketsByDatasetId,
      };
    },
  });
}

/**
 * Maps query-facing needed column names to physical Parquet headers using the
 * already-read catalog and location definitions, without re-reading columns.
 */
export function getNeededParquetColumnsForQuery(
  options: Readonly<{
    catalog: QueryCatalog;
    datasetColumnSource: DatasetColumnSource;
    queryOptions: RunLeasedQueryOptions;
  }>,
): NeededColumnsByDatasetId {
  const { catalog, datasetColumnSource, queryOptions } = options;
  if (queryOptions.queryDependencies.length === 0) {
    return {};
  }
  const inferred = getNeededColumnsFromQuery({
    conceptRelations: queryOptions.conceptRelations,
    datasetIds: queryOptions.queryDependencies,
    rawSql: queryOptions.rawSql,
  });
  const requestedByDatasetId: NeededColumnsByDatasetId = {
    ...inferred,
    ...queryOptions.neededColumnsByDatasetId,
  };
  if (datasetColumnSource === "stored") {
    return requestedByDatasetId;
  }
  const columnsByDatasetId = makeBucketRecord(catalog.columns ?? [], {
    key: "datasetId",
  });
  return Object.fromEntries(
    queryOptions.queryDependencies.map((datasetId) => {
      return [
        datasetId,
        getParquetColumnNamesFromNeeded({
          datasetColumns: columnsByDatasetId[datasetId] ?? [],
          needed: requestedByDatasetId[datasetId] ?? "all",
          locationColumns:
            catalog.locations.locationColumnsByDatasetId[datasetId],
          locationBinding: catalog.locations.bindingByDatasetId[datasetId],
          locationState: catalog.locations.stateByDatasetId[datasetId],
        }),
      ];
    }),
  );
}
