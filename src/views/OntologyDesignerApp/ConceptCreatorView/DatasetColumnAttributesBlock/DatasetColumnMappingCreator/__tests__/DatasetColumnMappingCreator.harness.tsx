/** React test harness for `DatasetColumnMappingCreator` suites. */
import { useForm } from "@avandar/ui/hooks";
import { ConceptCreatorStore } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptCreatorStore/index";
import { createBucketColumnValidator } from "@/views/OntologyDesignerApp/ConceptCreatorView/createBucketColumnValidator/createBucketColumnValidator";
import {
  makeInitialCreatorFormValues,
  MISSING_DATE_COLUMN_MESSAGE,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/__tests__/DatasetColumnMappingCreator.fixtures";
import { DatasetColumnMappingCreator } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/DatasetColumnMappingCreator";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactNode } from "react";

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
    initialValues: makeInitialCreatorFormValues(columnDataType, hasDateColumn),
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
