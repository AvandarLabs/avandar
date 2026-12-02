import { VIRTUAL_SQL_DEFINITION_KIND } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Gives each virtual relation source the SQL of its dataset's definition, so
 * the query runner acquires a virtual dataset with exactly the SQL its cache
 * probes compared against. The definitions and the virtual records are read
 * from separate cached entries, and when those disagree, acquiring with the
 * record's SQL would load a table the next probe sees as not current, so
 * every query would reload it.
 *
 * Sources that are not virtual, or whose dataset has no virtual SQL
 * definition, are returned unchanged. The inputs are never mutated.
 */
export function alignVirtualSourcesWithDefinitions(
  options: Readonly<{
    relationSources: readonly RelationSource[];
    definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  }>,
): RelationSource[] {
  return options.relationSources.map((relationSource) => {
    const definition = options.definitionByDatasetId[relationSource.dataset.id];
    if (
      relationSource.sourceType !== "virtual" ||
      definition?.kind !== VIRTUAL_SQL_DEFINITION_KIND
    ) {
      return relationSource;
    }
    return {
      ...relationSource,
      sourceDataset: {
        ...relationSource.sourceDataset,
        rawSql: definition.text,
      },
    };
  });
}
