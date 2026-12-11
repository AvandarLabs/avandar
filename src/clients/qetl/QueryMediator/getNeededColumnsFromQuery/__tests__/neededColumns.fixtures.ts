/**
 * Datasets, a concept, and a concept plan shared by the
 * `getNeededColumnsFromQuery` and `collectMultiDatasetColumns` test suites.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
export const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
export const B_DATASET_ID =
  "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
export const A_TABLE = `"${DATASET_ID}"`;
export const B_TABLE = `"${B_DATASET_ID}"`;
export const CONCEPT_TABLE = `"concept_${CONCEPT_ID}"`;
export const BOTH_DATASETS_ALL = {
  [DATASET_ID]: "all",
  [B_DATASET_ID]: "all",
};

export const AGE_COLUMN: Extract<
  ConceptAttributeColumn,
  { kind: "dataset_column" }
> = {
  kind: "dataset_column",
  attributeId: "attr-age" as ConceptAttribute.Id,
  attributeName: "age",
  selectColumnName: "age_years",
  datasetId: DATASET_ID,
  columnDataType: "bigint",
  primaryKeyColumnName: "person_id",
  valuePickerRuleType: "first",
  valueShape: "single",
};

export const CONCEPT_PLAN: ConceptRelationPlan = {
  ref: { kind: "concept", id: CONCEPT_ID },
  contributingDatasetIds: [DATASET_ID],
  spineRows: [{ externalId: "p1", statusName: "Active" }],
  attributeColumns: [AGE_COLUMN],
};
