import { VIRTUAL_SQL_DEFINITION_KIND } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import type { LogicalDefinition } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { RelationSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/**
 * Gives each virtual relation source the SQL of its dataset's definition, so
 * a virtual dataset is acquired from the SQL its cache probes compared
 * against. Sources that are not virtual, or whose dataset has no virtual SQL
 * definition, are returned unchanged. The inputs are never mutated.
 *
 * Called by `_acquireRelations` on the sources it is about to acquire.
 */
export function alignVirtualSourcesWithDefinitions(
  options: Readonly<{
    relationSources: readonly RelationSource[];
    definitionByDatasetId: Readonly<Record<string, LogicalDefinition>>;
  }>,
): RelationSource[] {
  return options.relationSources.map((relationSource) => {
    // The definitions and the virtual records come from separate cached
    // entries. When they disagree, the record's SQL would load a table the
    // next probe sees as not current, so every query would reload it.
    const definition = options.definitionByDatasetId[relationSource.dataset.id];
    return relationSource.sourceType !== "virtual" ||
      definition?.kind !== VIRTUAL_SQL_DEFINITION_KIND
      ? relationSource
      : {
          ...relationSource,
          sourceDataset: {
            ...relationSource.sourceDataset,
            rawSql: definition.text,
          },
        };
  });
}
