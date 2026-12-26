import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { makeProjectionDescriptorsFromSql } from "$/models/queries/QueryResultColumnBindings/makeProjectionDescriptorsFromSql/makeProjectionDescriptorsFromSql";
import { reconcileQueryResultColumnBindings } from "$/models/queries/QueryResultColumnBindings/reconcileQueryResultColumnBindings/reconcileQueryResultColumnBindings";
import { createQueryMetadataProvenance } from "@/clients/queries/createQueryMetadataProvenance";
import { runColumnSchemaQuery } from "@/clients/queries/runColumnSchemaQuery/runColumnSchemaQuery";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type {
  QueryResultColumnBindings,
  ProjectionDescriptor,
  QueryResultColumnBindingRegistry,
} from "$/models/queries/QueryResultColumnBindings/QueryResultColumnBindings.types";
import type { QueryMetadataProvenance } from "@/clients/queries/createQueryMetadataProvenance";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { QueryClient } from "@tanstack/react-query";

/** Query ownership and identity seeds used for unfiltered schema discovery. */
export type DataVizColumnBindingsOptions = {
  scopeKey: string;
  rawSql: string;
  initialRegistry: QueryResultColumnBindingRegistry | undefined;
  auth: StructuredQueryAuth;
  projections: readonly ProjectionDescriptor[];
};
type VerifiedSchema = QueryResultColumnBindings & {
  metadataProvenance: QueryMetadataProvenance;
  rawColumns: readonly QueryResult.Column[];
};
const DISCOVERY_QUERY_KEY = "data-viz-column-bindings-v2";

type DiscoveryOptions = {
  queryKey: readonly [string, StructuredQueryAuth, string, string];
  queryFn: () => Promise<VerifiedSchema>;
  meta: { persist: false };
  staleTime: number;
};

function _createSchema({
  options,
  columns,
  previous,
  metadataProvenance,
}: {
  options: Readonly<DataVizColumnBindingsOptions>;
  columns: readonly QueryResult.Column[];
  previous: QueryResultColumnBindingRegistry | undefined;
  metadataProvenance: QueryMetadataProvenance;
}): VerifiedSchema {
  const schema = reconcileQueryResultColumnBindings({
    scopeKey: options.scopeKey,
    sqlKey: normalizeSqlForSubquery(options.rawSql),
    columns,
    projections:
      options.projections.length > 0
        ? options.projections
        : makeProjectionDescriptorsFromSql({ sql: options.rawSql, columns }),
    previous,
  });
  return { ...schema, rawColumns: columns, metadataProvenance };
}

async function _discoverSchema(
  options: Readonly<DataVizColumnBindingsOptions>,
): Promise<VerifiedSchema> {
  const columns = await runColumnSchemaQuery({
    rawSql: normalizeSqlForSubquery(options.rawSql),
    auth: options.auth,
  });
  return _createSchema({
    options: options,
    columns: columns,
    previous: options.initialRegistry,
    metadataProvenance: createQueryMetadataProvenance(),
  });
}
function _getQueryOptions(
  options: Readonly<DataVizColumnBindingsOptions>,
): DiscoveryOptions {
  return {
    // Saved registries seed identities without splitting the discovery cache.
    // oxlint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey: [
      DISCOVERY_QUERY_KEY,
      options.auth,
      options.scopeKey,
      normalizeSqlForSubquery(options.rawSql),
    ],
    queryFn: () => {
      return _discoverSchema(options);
    },
    meta: { persist: false },
    staleTime: Infinity,
  };
}
async function _get({
  options,
  queryClient,
}: Readonly<{
  options: Readonly<DataVizColumnBindingsOptions>;
  queryClient: QueryClient;
}>): Promise<QueryResultColumnBindings> {
  return await queryClient.ensureQueryData(_getQueryOptions(options));
}

/**
 * Keeps the cached schema unless the run's metadata is newer than it and from
 * the same session. Otherwise the schema is rebuilt from the run's columns.
 */
function _mergeRefreshedSchema({
  previous,
  provenance,
  options,
  columns,
}: {
  previous: VerifiedSchema | undefined;
  provenance: QueryMetadataProvenance;
  options: Readonly<DataVizColumnBindingsOptions>;
  columns: readonly QueryResult.Column[];
}): VerifiedSchema | undefined {
  if (
    !previous ||
    provenance.session !== previous.metadataProvenance.session ||
    provenance.sequence <= previous.metadataProvenance.sequence
  ) {
    return previous;
  }
  return JSON.stringify(previous.rawColumns) === JSON.stringify(columns)
    ? { ...previous, metadataProvenance: provenance }
    : _createSchema({
        options,
        columns,
        previous: previous.registry,
        metadataProvenance: provenance,
      });
}

/** Updates verified metadata only for the SQL executed by the owning block. */
function _refresh({
  options,
  queryClient,
  result,
  expectedSql,
}: Readonly<{
  options: Readonly<DataVizColumnBindingsOptions>;
  queryClient: QueryClient;
  result: Readonly<
    QueryResult.T & {
      executedSql: string | undefined;
      metadataProvenance?: QueryMetadataProvenance;
    }
  >;
  expectedSql: string;
}>): void {
  const provenance = result.metadataProvenance;
  if (result.executedSql !== expectedSql || !provenance) {
    return;
  }
  queryClient.setQueryData<VerifiedSchema>(
    [
      DISCOVERY_QUERY_KEY,
      options.auth,
      options.scopeKey,
      normalizeSqlForSubquery(options.rawSql),
    ],
    (previous) => {
      return _mergeRefreshedSchema({
        previous,
        provenance,
        options,
        columns: result.columns,
      });
    },
  );
}
/**
 * Caches, for each chart, the column IDs of its query's `QueryResult` columns,
 * read from the schema of the chart's SQL before any filter applies and
 * seeded with the chart's saved bindings. Rendering, field edits, and the
 * dashboard save share one entry, so a column keeps one ID across them.
 *
 * `useDataVizColumnBindings` reads it through `getQueryOptions`,
 * `useRefreshDataVizColumnBindings` calls `refresh` after a chart's query
 * runs, and `DashboardColumnBindingPreparation` calls `get` to prepare a chart.
 */
export const DataVizColumnBindings = {
  /** Returns the common unfiltered discovery query and cache policy. */
  getQueryOptions: _getQueryOptions,
  /**
   * Reuses or discovers the column IDs of the owning query's `QueryResult`
   * columns.
   */
  get: _get,
  /** Publishes newer execution metadata for the same query owner. */
  refresh: _refresh,
};
