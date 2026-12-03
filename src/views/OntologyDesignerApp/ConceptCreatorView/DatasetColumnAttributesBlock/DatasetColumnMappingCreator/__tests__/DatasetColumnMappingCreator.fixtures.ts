/** Shared fixtures and helpers for `DatasetColumnMappingCreator` suites. */
import { uuid } from "$/lib/uuid";
import { within } from "@/test-utils";
import { getMantineSelectDropdown } from "@/test-utils/pickMantineSelectOption";
import {
  getDefaultConceptFormValues,
  makeDefaultDatasetColumnAttribute,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";

const DATASET = { id: uuid<Dataset.Id>() } as Dataset.T;

/**
 * Shared date column included on the test dataset when `hasDateColumn` is true.
 */
export const VISIT_DATE_COLUMN = {
  id: uuid<DatasetColumn.Id>(),
  name: "visit_date",
  datasetId: DATASET.id,
  dataType: "date",
} as DatasetColumn.T;

/** Validation message shown when a per-period field has no date column. */
export const MISSING_DATE_COLUMN_MESSAGE =
  "Choose the date column for this field";

/** Builds initial `ConceptFormValues` for one dataset-column attribute test. */
export function makeInitialCreatorFormValues(
  columnDataType: AvaDataType.T,
  hasDateColumn: boolean,
): ConceptFormValues {
  const defaults = getDefaultConceptFormValues();
  const column = {
    id: uuid<DatasetColumn.Id>(),
    name: "district",
    dataType: columnDataType,
  } as DatasetColumn.T;
  const attribute = makeDefaultDatasetColumnAttribute({
    conceptId: defaults.id,
    name: "district",
    dataset: DATASET,
    datasetColumn: column,
  });
  return {
    ...defaults,
    sourceDatasets: [
      {
        dataset: {
          ...DATASET,
          columns: hasDateColumn ? [column, VISIT_DATE_COLUMN] : [column],
        } as ConceptFormValues["sourceDatasets"][number]["dataset"],
      },
    ],
    datasetColumnAttributes: [
      {
        ...attribute,
        mappings: {
          ...attribute.mappings,
          datasetColumn: {
            ...attribute.mappings.datasetColumn,
            valuePickerRuleType: "count",
          },
        },
      },
    ],
  };
}

/** The option labels the field's value rule select offers, in order. */
export function getOfferedRules(): string[] {
  return within(
    getMantineSelectDropdown(/If there are multiple district values/),
  )
    .queryAllByRole("option", { hidden: true })
    .map((option) => {
      return option.textContent ?? "";
    });
}
