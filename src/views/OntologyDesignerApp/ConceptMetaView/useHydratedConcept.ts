import { where } from "@avandar/utils";
import { useMemo } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { AttributeMapping } from "$/models/ontology/AttributeMapping/AttributeMapping.types";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";

function _getDatasetIdsFromMappings(
  mappings: readonly AttributeMapping[] | undefined,
): DatasetId[] {
  const datasetIds = new Set<DatasetId>();
  mappings?.forEach((mapping) => {
    if (mapping.type === "dataset_column") {
      datasetIds.add(mapping.datasetId);
    }
  });
  return [...datasetIds];
}

type BuildHydratedConceptOptions = {
  concept: Concept.T;
  datasets: Dataset.T[] | undefined;
  conceptAttributes: readonly ConceptAttribute.T[] | undefined;
  mappings: readonly AttributeMapping[] | undefined;
};

function _buildHydratedConcept(
  options: BuildHydratedConceptOptions,
): Concept.T<"Full"> {
  const { concept, datasets, conceptAttributes, mappings } = options;
  return {
    ...concept,
    datasets,
    attributes: conceptAttributes?.map((attribute) => {
      const mapping = mappings?.find((candidate) => {
        return candidate.conceptAttributeId === attribute.id;
      });
      return { ...attribute, mappingType: attribute.mappingType, mapping };
    }),
  };
}

/**
 * Given a concept, finish hydrating it.
 *
 * We query for its attributes and value mappings and add them to the config.
 *
 * @param options
 * @param options.concept
 */
export function useHydratedConcept({ concept }: { concept: Concept.T }): [
  Concept.T<"Full">,
  {
    isLoadingAttributes: boolean;
    isLoadingDatasets: boolean;
    isLoadingAttributeMappings: boolean;
  },
] {
  const [conceptAttributes, isLoadingAttributes] =
    ConceptAttributeClient.useGetAll(where("concept_id", "eq", concept.id));
  const [mappings, isLoadingAttributeMappings] =
    ConceptAttributeClient.useGetAllAttributeMappings({
      attributes: conceptAttributes,
      useQueryOptions: { enabled: !!conceptAttributes },
    });
  const datasetsToLoad = useMemo(() => {
    return _getDatasetIdsFromMappings(mappings);
  }, [mappings]);
  const [datasets, isLoadingDatasets] = DatasetClient.useGetAll({
    ...where("id", "in", datasetsToLoad),
    useQueryOptions: { enabled: datasetsToLoad.length > 0 },
  });
  const hydratedConcept = useMemo(() => {
    return _buildHydratedConcept({
      concept,
      datasets,
      conceptAttributes,
      mappings,
    });
  }, [concept, datasets, conceptAttributes, mappings]);

  return [
    hydratedConcept,
    {
      isLoadingAttributes,
      isLoadingDatasets,
      isLoadingAttributeMappings,
    },
  ];
}
