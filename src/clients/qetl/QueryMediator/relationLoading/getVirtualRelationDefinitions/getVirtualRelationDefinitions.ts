import { where } from "@avandar/utils";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";

/** The definition kind a virtual dataset's cached rows are keyed by. */
export const VIRTUAL_SQL_DEFINITION_KIND = "virtual_sql";

/**
 * A virtual dataset's defining SQL as the definition its cached rows are
 * stored and probed under, so an edited definition is a miss.
 */
export function makeVirtualRelationDefinition(
  rawSql: string,
): LogicalDefinition {
  return { kind: VIRTUAL_SQL_DEFINITION_KIND, text: rawSql };
}

/**
 * Each virtual dataset's definition among `datasetIds`, by dataset id, so a
 * loaded table or stored rows built from other SQL are seen as out of date.
 * Other datasets are left out: they have no defining text. A failed read is
 * logged and returns no definitions, so the query still runs.
 *
 * Called by `_readQueryCatalog` before the query's relations are probed.
 */
export async function getVirtualRelationDefinitions(
  datasetIds: readonly Dataset.Id[],
): Promise<Record<string, LogicalDefinition>> {
  if (datasetIds.length === 0) {
    return {};
  }
  try {
    // Read under a query key built from `datasetIds`, separate from the one
    // acquisition reads records under. `alignVirtualSourcesWithDefinitions`
    // makes acquisition run the SQL read here, so the rows it stores match
    // the next probe. Each definition is checked against the tables already
    // loaded into DuckDB, then against the storage tier for any dataset those
    // tables cannot serve.
    const sources = await VirtualDatasetClient.withCache(AvaQueryClient)
      .withEnsureQueryData()
      .getAll(where("dataset_id", "in", datasetIds));
    return Object.fromEntries(
      sources.map((source) => {
        return [source.datasetId, makeVirtualRelationDefinition(source.rawSql)];
      }),
    );
  } catch (error) {
    // Without definitions, a table already loaded into DuckDB is served
    // without a definition check. A virtual dataset probes the storage tier
    // with no definition, so only rows stored without one can serve it, and
    // otherwise it is acquired again.
    Logger.error(
      "Could not read virtual dataset definitions; the query runs without them",
      { error },
    );
    return {};
  }
}
