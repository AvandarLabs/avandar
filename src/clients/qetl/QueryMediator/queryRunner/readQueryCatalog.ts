import { getVirtualRelationDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type {
  DatasetColumnSource,
  LoadedColumnReplacements,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** What a query reads from the dataset catalog before it loads relations. */
export type QueryCatalog = {
  /** Undefined for a `stored` session and for a query that names no dataset. */
  columnReplacements: LoadedColumnReplacements | undefined;
  /**
   * Each virtual dataset's definition: its storage entries' key, and what its
   * loaded table must have been built from.
   */
  definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
};

/**
 * Reads each dataset's renames, casts, and conversions, with the projection
 * key its loaded view is checked against, and each virtual dataset's
 * definition. A `stored` session reads nothing: its Parquet already holds
 * the query-facing columns, and its visitor may hold no grant on the
 * catalog. A query that names no dataset reads nothing either. Every other
 * query reads it, mostly from the query cache, because a view already in
 * DuckDB is only current if its projection, and a virtual dataset's
 * definition, still is.
 *
 * Called by `_loadQueryRelations` before it probes either relation tier.
 */
export async function readQueryCatalog(
  options: Readonly<{
    datasetColumnSource: DatasetColumnSource;
    queryDependencies: readonly Dataset.Id[];
  }>,
): Promise<QueryCatalog> {
  if (
    options.datasetColumnSource === "stored" ||
    options.queryDependencies.length === 0
  ) {
    return { columnReplacements: undefined, definitionByDatasetId: {} };
  }
  const [columnReplacements, definitionByDatasetId] = await Promise.all([
    loadColumnReplacements(options.queryDependencies),
    getVirtualRelationDefinitions(options.queryDependencies),
  ]);
  return { columnReplacements, definitionByDatasetId };
}
