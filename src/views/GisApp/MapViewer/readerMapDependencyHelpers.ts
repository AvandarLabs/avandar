import { prop, where } from "@avandar/utils";
import { getDatasetIdsFromMapConfig } from "@/clients/maps/getDatasetIdsFromMapConfig/getDatasetIdsFromMapConfig";
import { getRelationsFromCompoundMapQuery } from "@/clients/maps/getRelationsFromCompoundMapQuery";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { DatasetColumnMappingClient } from "@/clients/ontology/DatasetColumnMappingClient";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * The datasets and case types useReaderMapGrant must verify before
 * drawing any layer. An untraceable query withholds the entire map.
 */
export function getReaderMapDependenciesFromConfig(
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

/**
 * The case type fields and all datasets feeding them for useReaderMapGrant.
 * A case type absent from the workspace metadata cannot authorize a layer.
 */
export async function loadReaderMapConcepts(
  options: Readonly<{
    workspaceId: Workspace.Id;
    conceptIds: readonly Concept.Id[];
  }>,
): Promise<
  | { kind: "noAccess" }
  | { kind: "ready"; attributes: ConceptAttribute.T[]; datasetIds: Dataset.Id[] }
> {
  const inWorkspace = where("workspace_id", "eq", options.workspaceId);
  const [attributes, mappings] = await Promise.all([
    ConceptAttributeClient.getAll(inWorkspace),
    DatasetColumnMappingClient.getAll(inWorkspace),
  ]);
  const knownConcepts = new Set(attributes.map(prop("conceptId")));
  const allKnown = options.conceptIds.every((id) => {
    return knownConcepts.has(id);
  });
  if (!allKnown) {
    return { kind: "noAccess" };
  }
  const fields = attributes.filter((attribute) => {
    return options.conceptIds.includes(attribute.conceptId);
  });
  const attributeIds = new Set(fields.map(prop("id")));
  const datasetIds = mappings
    .filter((mapping) => {
      return attributeIds.has(mapping.conceptAttributeId);
    })
    .map(prop("datasetId"));
  return { kind: "ready", attributes: fields, datasetIds };
}
