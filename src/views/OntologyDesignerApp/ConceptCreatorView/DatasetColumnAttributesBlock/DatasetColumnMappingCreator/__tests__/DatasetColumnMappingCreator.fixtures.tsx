/** Shared test harness and helpers for `DatasetColumnMappingCreator` suites. */
import { useForm } from "@avandar/ui/hooks";
import { uuid } from "$/lib/uuid";
import { within } from "@/test-utils";
import { getMantineSelectDropdown } from "@/test-utils/pickMantineSelectOption";
import { ConceptCreatorStore } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorStore/index";
import {
  getDefaultConceptFormValues,
  makeDefaultDatasetColumnAttribute,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import { createBucketColumnValidator } from "@/views/OntologyDesignerApp/ConceptCreatorView/createBucketColumnValidator/createBucketColumnValidator";
import { DatasetColumnMappingCreator } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/DatasetColumnMappingCreator";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactNode } from "react";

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

type Props = {
  columnDataType: AvaDataType.T;
  /** Whether the dataset's ID column is the one this field reads. */
  isIdentifierColumn?: boolean;
  /** Whether the case type's title is the field this one reads. */
  isLabelColumn?: boolean;
  /** Whether the field's dataset has a date column a period can use. */
  hasDateColumn?: boolean;
  /** Receives the form on every render, so a test can read its values. */
  onForm?: (conceptForm: FormType<ConceptFormValues>) => void;
};

function _makeInitialFormValues(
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

/** The creator for one field, "district", over a column of the given type. */
export function CreatorHarness({
  columnDataType,
  isIdentifierColumn = false,
  isLabelColumn = false,
  hasDateColumn = true,
  onForm,
}: Readonly<Props>): ReactNode {
  const conceptForm: FormType<ConceptFormValues> = useForm<ConceptFormValues>({
    mode: "uncontrolled",
    validate: {
      datasetColumnAttributes: {
        bucketGrain: createBucketColumnValidator(MISSING_DATE_COLUMN_MESSAGE),
      },
    },
    initialValues: _makeInitialFormValues(columnDataType, hasDateColumn),
  });
  onForm?.(conceptForm);
  return (
    <ConceptCreatorStore.Provider>
      <DatasetColumnMappingCreator
        conceptForm={conceptForm}
        attributeIdx={0}
        attributeName="district"
        columnDataType={columnDataType}
        isIdentifierColumn={isIdentifierColumn}
        isLabelColumn={isLabelColumn}
      />
    </ConceptCreatorStore.Provider>
  );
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
