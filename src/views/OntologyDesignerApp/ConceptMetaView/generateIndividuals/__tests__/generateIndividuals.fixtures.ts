/** Shared test builders and constants for `generateIndividuals` unit suites. */
import { Model } from "@avandar/models";
import { uuid } from "$/lib/uuid";
import { getStagingIndividualsTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  DatasetColumnId,
  DatasetColumnRead,
} from "$/models/datasets/DatasetColumn/DatasetColumn.types";
import type {
  DatasetColumnMapping,
  DatasetColumnMappingId,
} from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { BuildableConcept } from "$/models/ontology/Concept/Concept.types";
import type { ConceptAttributeId } from "$/models/ontology/ConceptAttribute/ConceptAttribute.types";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";

/** Workspace id shared by generated test fixtures. */
export const WORKSPACE_ID = uuid<Workspace.Id>();

/** Concept id shared by generated test fixtures. */
export const CONCEPT_ID = uuid<Concept.Id>();

/** Dataset id shared by generated test fixtures. */
export const DATASET_ID = uuid<Dataset.Id>();

/** Identifier dataset column id used in test fixtures. */
export const EXTERNAL_ID_COLUMN_ID = uuid<DatasetColumnId>();

/** Name dataset column id used in test fixtures. */
export const NAME_COLUMN_ID = uuid<DatasetColumnId>();

/** Prefixed DuckDB staging table name for `CONCEPT_ID`. */
export const STAGING_TABLE = getStagingIndividualsTableName(CONCEPT_ID);

/** Builds a minimal `DatasetColumn` read fixture for the shared dataset. */
export function makeDatasetColumn(
  id: DatasetColumnId,
  name: string,
  dataType: DatasetColumnRead["dataType"] = "varchar",
): DatasetColumnRead {
  return Model.make("DatasetColumn", {
    id,
    name,
    originalName: name,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    description: undefined,
    dataType,
    detectedDataType: "VARCHAR" as const,
    originalDataType: "VARCHAR",
    columnIdx: 0,
    createdAt: "2026-08-19T00:00:00.000Z",
    updatedAt: "2026-08-19T00:00:00.000Z",
  });
}

function _makeMapping(options: {
  conceptAttributeId: ConceptAttributeId;
  datasetColumnId: DatasetColumnId;
  valuePickerRuleType?: DatasetColumnMapping["valuePickerRuleType"];
}): DatasetColumnMapping {
  return {
    id: uuid<DatasetColumnMappingId>(),
    workspaceId: WORKSPACE_ID,
    type: "dataset_column",
    conceptAttributeId: options.conceptAttributeId,
    valuePickerRuleType: options.valuePickerRuleType ?? "first",
    datasetId: DATASET_ID,
    datasetColumnId: options.datasetColumnId,
    bucketColumnId: undefined,
    createdAt: "2026-08-19T00:00:00.000Z",
    updatedAt: "2026-08-19T00:00:00.000Z",
  };
}

type MakeConceptAttributeArgs = {
  id: ConceptAttributeId;
  name: string;
  isIdentifier: boolean;
  isLabel: boolean;
  datasetColumnId: DatasetColumnId;
  valuePickerRuleType?: DatasetColumnMapping["valuePickerRuleType"];
};

function _makeConceptAttribute(
  args: MakeConceptAttributeArgs,
): BuildableConcept["attributes"][number] {
  return {
    ...Model.make("ConceptAttribute", {
      id: args.id,
      conceptId: CONCEPT_ID,
      workspaceId: WORKSPACE_ID,
      name: args.name,
      description: undefined,
      createdAt: "2026-08-19T00:00:00.000Z",
      updatedAt: "2026-08-19T00:00:00.000Z",
      dataType: "varchar" as const,
      mappingType: "dataset_column" as const,
      isLabel: args.isLabel,
      isIdentifier: args.isIdentifier,
      allowManualEdit: false,
      isArray: false,
      bucketGrain: undefined,
    }),
    mapping: _makeMapping({
      conceptAttributeId: args.id,
      datasetColumnId: args.datasetColumnId,
      valuePickerRuleType: args.valuePickerRuleType,
    }),
  };
}

/**
 * A concept with the minimum `generateIndividuals` reads: one identifier
 * attribute and one label attribute, each mapped to a dataset column.
 */
export function makeConcept(
  labelRuleType?: DatasetColumnMapping["valuePickerRuleType"],
): BuildableConcept {
  return {
    ...Model.make("Concept", {
      id: CONCEPT_ID,
      workspaceId: WORKSPACE_ID,
      ownerId: uuid<UserId>(),
      name: "Person",
      description: undefined,
      createdAt: "2026-08-19T00:00:00.000Z",
      updatedAt: "2026-08-19T00:00:00.000Z",
      allowManualCreation: false,
      defaultStatusId: uuid<ConceptStatus.Id>(),
    }),
    datasets: [],
    attributes: [
      _makeConceptAttribute({
        id: uuid<ConceptAttributeId>(),
        name: "person_id",
        isIdentifier: true,
        isLabel: false,
        datasetColumnId: EXTERNAL_ID_COLUMN_ID,
      }),
      _makeConceptAttribute({
        id: uuid<ConceptAttributeId>(),
        name: "full_name",
        isIdentifier: false,
        isLabel: true,
        datasetColumnId: NAME_COLUMN_ID,
        valuePickerRuleType: labelRuleType,
      }),
    ],
  };
}
