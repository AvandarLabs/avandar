/**
 * Shared test builders and column fixtures for `createdCaseTypeToFormValues`.
 */
import { uuid } from "$/lib/uuid";
import { createdCaseTypeToFormValues } from "@/views/OntologyDesignerApp/createdCaseTypeToFormValues/createdCaseTypeToFormValues";
import type { DatasetId } from "$/models/datasets/Dataset/Dataset.types";
import type { DatasetColumnId } from "$/models/datasets/DatasetColumn/DatasetColumn.types";
import type { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  ChatCreatedCaseAttribute,
  ChatCreatedCaseType,
} from "$/types/chat.types";
import type { AttributeFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

/** Primary test dataset id. */
export const DATASET_ID = uuid<DatasetId>();

/** Secondary census dataset id for multi-dataset tests. */
export const CENSUS_DATASET_ID = uuid<DatasetId>();

/** Primary key column id on `DATASET_ID`. */
export const PK_COLUMN_ID = uuid<DatasetColumnId>();

/** Status text column id on `DATASET_ID`. */
export const STATUS_COLUMN_ID = uuid<DatasetColumnId>();

/** Join key column id on `CENSUS_DATASET_ID`. */
export const CENSUS_KEY_COLUMN_ID = uuid<DatasetColumnId>();

/** Population numeric column id on `CENSUS_DATASET_ID`. */
export const POPULATION_COLUMN_ID = uuid<DatasetColumnId>();

/** Visit date column id on `DATASET_ID`. */
export const VISIT_DATE_COLUMN_ID = uuid<DatasetColumnId>();

/** Visits numeric column id on `DATASET_ID`. */
export const VISITS_COLUMN_ID = uuid<DatasetColumnId>();

/** Census date column id on `CENSUS_DATASET_ID`. */
export const CENSUS_DATE_COLUMN_ID = uuid<DatasetColumnId>();

/** Shared workspace id for conversion tests. */
export const WORKSPACE_ID = uuid<Workspace.Id>();

/** Shared dataset columns passed into `createdCaseTypeToFormValues`. */
export const COLUMNS = [
  {
    id: PK_COLUMN_ID,
    datasetId: DATASET_ID,
    name: "case_id",
    dataType: "varchar" as const,
  },
  {
    id: STATUS_COLUMN_ID,
    datasetId: DATASET_ID,
    name: "status",
    dataType: "varchar" as const,
  },
  {
    id: CENSUS_KEY_COLUMN_ID,
    datasetId: CENSUS_DATASET_ID,
    name: "fips",
    dataType: "varchar" as const,
  },
  {
    id: POPULATION_COLUMN_ID,
    datasetId: CENSUS_DATASET_ID,
    name: "population",
    dataType: "bigint" as const,
  },
  {
    id: VISIT_DATE_COLUMN_ID,
    datasetId: DATASET_ID,
    name: "visit_date",
    dataType: "date" as const,
  },
  {
    id: VISITS_COLUMN_ID,
    datasetId: DATASET_ID,
    name: "visits",
    dataType: "bigint" as const,
  },
  {
    id: CENSUS_DATE_COLUMN_ID,
    datasetId: CENSUS_DATASET_ID,
    name: "census_date",
    dataType: "date" as const,
  },
];

/** Builds a baseline chat-created COVID case type fixture. */
export function makeCovidCase(
  overrides?: Partial<ChatCreatedCaseType>,
): ChatCreatedCaseType {
  return {
    name: "COVID case",
    description: "A COVID-19 case record",
    allowManualCreation: false,
    identities: [{ datasetId: DATASET_ID, primaryKeyColumnId: PK_COLUMN_ID }],
    attributes: [
      {
        name: "Case status",
        kind: "dataset_column",
        datasetId: DATASET_ID,
        columnId: STATUS_COLUMN_ID,
        isLabel: true,
      },
      { name: "Notes", kind: "manual_entry" },
    ],
    ...overrides,
  };
}

/** A chat attribute averaging visits per month, by `bucketColumnId`. */
export function makeVisitsPerMonth(
  bucketColumnId: string,
): ChatCreatedCaseAttribute {
  return {
    name: "Visits per month",
    kind: "dataset_column",
    datasetId: DATASET_ID,
    columnId: VISITS_COLUMN_ID,
    valueShape: "bucketed_list",
    valuePickerRuleType: "avg",
    bucketGrain: "month",
    bucketColumnId,
  };
}

/** Finds an attribute by name in converted form values. */
export function findAttribute(
  values: ReturnType<typeof createdCaseTypeToFormValues>,
  name: string,
): AttributeFormValues | undefined {
  return values.attributes.find((attribute) => {
    return attribute.name === name;
  });
}

/** Converts a case type with one field, "Field", reading `columnId`. */
export function convertField(options: {
  columnId: string;
  valuePickerRuleType: ValuePickerRule.T;
}): AttributeFormValues | undefined {
  const column = COLUMNS.find((candidate) => {
    return candidate.id === options.columnId;
  });
  const formValues = createdCaseTypeToFormValues({
    caseType: makeCovidCase({
      identities: [
        { datasetId: DATASET_ID, primaryKeyColumnId: PK_COLUMN_ID },
        {
          datasetId: CENSUS_DATASET_ID,
          primaryKeyColumnId: CENSUS_KEY_COLUMN_ID,
        },
      ],
      attributes: [
        {
          name: "Field",
          kind: "dataset_column",
          datasetId: column?.datasetId ?? DATASET_ID,
          columnId: options.columnId,
          valuePickerRuleType: options.valuePickerRuleType,
        },
      ],
    }),
    workspaceId: WORKSPACE_ID,
    columns: COLUMNS,
  });
  return formValues.attributes.find((attribute) => {
    return attribute.name === "Field";
  });
}
