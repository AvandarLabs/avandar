import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptId } from "$/models/ontology/Concept/Concept.types";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeId } from "$/models/ontology/ConceptAttribute/ConceptAttribute.types";
import type { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import type {
  ChatCaseSourceDataset,
  ChatCreatedCaseAttribute,
} from "$/types/chat.types";
import type { AttributeFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

/**
 * A dataset column as the column catalog lists it, with only the fields the
 * form mapping reads.
 */
export type CatalogColumn = Pick<
  DatasetColumn.T,
  "id" | "datasetId" | "name" | "dataType"
>;

/**
 * How a mapped attribute keeps its values. A per-period attribute carries
 * its period and its date column, already checked against the catalog.
 */
export type MappedAttributeShape =
  | { valueShape: "single" | "list" }
  | {
      valueShape: "bucketed_list";
      bucketGrain: ConceptAttribute.BucketGrain;
      bucketColumnId: DatasetColumn.Id;
    };

/** The inputs for the mappings of a field that reads one dataset column. */
export type CreateMappingsFromColumnOptions = {
  conceptAttributeId: ConceptAttributeId;
  ruleType: ValuePickerRule.T;
  column: CatalogColumn;
  bucketColumnId: DatasetColumn.Id | undefined;
};

/** The inputs for the form field a mapped attribute becomes. */
export type MakeMappedAttributeOptions = {
  conceptId: ConceptId;
  name: string;
  description: string | undefined;
  column: CatalogColumn;
  isIdentifier: boolean;
  isLabel: boolean;
  shape: MappedAttributeShape;
  valuePickerRuleType: ValuePickerRule.T;
};

/** The inputs for the identifier attributes a case type still needs. */
export type MakeMissingIdentifierAttributesOptions = {
  identities: readonly ChatCaseSourceDataset[];
  mapped: readonly AttributeFormValues[];
  conceptId: ConceptId;
  columns: readonly CatalogColumn[];
};

/** The inputs for the shape of a chat attribute that reads a dataset column. */
export type GetShapeForAttributeOptions = {
  attribute: Extract<ChatCreatedCaseAttribute, { kind: "dataset_column" }>;
  column: CatalogColumn;
  columns: readonly CatalogColumn[];
  isIdentifier: boolean;
};

/** The inputs for the form field a dataset column attribute becomes. */
export type MakeAttributesFromDatasetColumnAttributeOptions = {
  attribute: Extract<ChatCreatedCaseAttribute, { kind: "dataset_column" }>;
  conceptId: ConceptId;
  columns: readonly CatalogColumn[];
  primaryKeyColumnIds: ReadonlySet<string>;
};
