/**
 * Datasets, a concept, and a concept plan shared by the
 * `getNeededColumnsFromQuery` and `collectMultiDatasetColumns` test suites.
 */

import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ConceptAttributeColumn } from "@/clients/qetl/QueryMediator/conceptRelation/buildConceptViewSql/buildConceptViewSql";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";

/** The first dataset id in the multi-dataset fixtures, written `A` in tests. */
export const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
/** The id of the concept whose view and plan the fixtures use. */
export const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;
/** The second dataset id in the multi-dataset fixtures, written `B`. */
export const B_DATASET_ID =
  "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as Dataset.Id;
/** Dataset A as a quoted table name in SQL. */
export const A_TABLE = `"${DATASET_ID}"`;
/** Dataset B as a quoted table name in SQL. */
export const B_TABLE = `"${B_DATASET_ID}"`;
/** The concept view as a quoted table name in SQL. */
export const CONCEPT_TABLE = `"concept_${CONCEPT_ID}"`;
/** The result that loads every column of both datasets A and B. */
export const BOTH_DATASETS_ALL = {
  [DATASET_ID]: "all",
  [B_DATASET_ID]: "all",
};

/** One concept attribute column, read from dataset A. */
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

/** A concept plan whose only contributing dataset is A. */
export const CONCEPT_PLAN: ConceptRelationPlan = {
  ref: { kind: "concept", id: CONCEPT_ID },
  contributingDatasetIds: [DATASET_ID],
  spineRows: [{ externalId: "p1", statusName: "Active" }],
  attributeColumns: [AGE_COLUMN],
};
