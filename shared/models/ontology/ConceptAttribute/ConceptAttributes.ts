import type { AttributeMappingType } from "$/models/ontology/AttributeMapping/AttributeMapping.types.ts";

/** Shared concept attributes configuration. */
export const ConceptAttributes = {
  /** Attribute mapping types metadata exposed by `ConceptAttributes`. */
  AttributeMappingTypesMetadata: {
    manual_entry: {
      type: "manual_entry",
      displayName: "Manual entry",
    },
    dataset_column: {
      type: "dataset_column",
      displayName: "Dataset column value",
    },
  } as const satisfies {
    [T in AttributeMappingType]: {
      type: T;
      displayName: string;
    };
  },
};
