import { makeIdLookupMap, where } from "@avandar/utils";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { getRelationsFromCompoundMapQuery } from "@/clients/maps/getRelationsFromCompoundMapQuery";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

function _fromConfig(
  config: Readonly<AvaMapConfig.T>,
): { datasetIds: Dataset.Id[]; conceptIds: Concept.Id[] } | undefined {
  try {
    const datasetIds = new Set(getDatasetIdsFromMapConfig(config));
    const conceptIds = new Set<Concept.Id>();
    config.layers.forEach(({ source }) => {
      if (source.dataSource?.__type === "Concept") {
        conceptIds.add(source.dataSource.id);
      }
      getRelationsFromCompoundMapQuery(source).forEach((relation) => {
        if (relation.kind === "dataset") {
          datasetIds.add(relation.id);
        } else {
          conceptIds.add(relation.id);
        }
      });
    });
    return { datasetIds: [...datasetIds], conceptIds: [...conceptIds] };
  } catch {
    return undefined;
  }
}

async function _loadConcepts(workspaceId: Workspace.Id): Promise<{
  attributes: ConceptAttribute.T[];
  sources: Map<Concept.Id, Dataset.Id[]>;
}> {
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const [attributes, mappings] = await Promise.all([
    ConceptAttributeClient.getAll(inWorkspace),
    DatasetColumnMappingClient.getAll(inWorkspace),
  ]);
  const fields = makeIdLookupMap(attributes);
  const sources = new Map<Concept.Id, Dataset.Id[]>();
  attributes.forEach(({ conceptId }) => {
    sources.set(conceptId, []);
  });
  mappings.forEach(({ conceptAttributeId, datasetId }) => {
    const field = fields.get(conceptAttributeId);
    if (field) {
      sources.get(field.conceptId)?.push(datasetId);
    }
  });
  return { attributes, sources };
}

function _getDatasetIdsFromConcepts({
  conceptIds,
  sources,
}: Readonly<{
  conceptIds: readonly Concept.Id[];
  sources: ReadonlyMap<Concept.Id, readonly Dataset.Id[]>;
}>): Dataset.Id[] | undefined {
  if (
    conceptIds.some((id) => {
      return !sources.has(id);
    })
  ) {
    return undefined;
  }
  return conceptIds.flatMap((id) => {
    return sources.get(id) ?? [];
  });
}

/** Resolves source dependencies for data page reader maps. */
export const ReaderMapDependencies = {
  /**
   * Identifies the map configuration's datasets and case types for
   * useReaderMapGrant.
   */
  fromConfig: _fromConfig,
  /**
   * Loads case type fields and source datasets for useReaderMapGrant
   * and loadReaderMapVirtualSnapshot. A known field can have no mapping.
   */
  loadConcepts: _loadConcepts,
  /**
   * Lists every mapped dataset for useReaderMapGrant and
   * loadReaderMapVirtualSnapshot. An unknown case type has no reliable list.
   */
  getDatasetIdsFromConcepts: _getDatasetIdsFromConcepts,
};
