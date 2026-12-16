import { makeDateColumnOptions } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRule";
import type { DateColumnOption } from "@/components/caseFields/makeDateColumnOptions/makeDateColumnOptions";
import type {
  AttributeFormValues,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";
import type { UseFieldReturnType } from "@mantine/form";

/** A field's stored shape: the columns the value shape switch writes. */
export type FormShapeFields = {
  isArray: boolean;
  bucketGrain: ConceptAttribute.BucketGrain | undefined;
  bucketColumnId: string | undefined;
};

/**
 * A dataset field's stored shape, kept up to date with the case type form.
 * Used by `ValueShapeFields` to decide which controls to show.
 */
export function useFormShapeFields(
  options: Readonly<{
    conceptForm: FormType<ConceptFormValues>;
    attributeIdx: number;
  }>,
): FormShapeFields {
  // The field can leave the form before the component showing it unmounts.
  const attribute: AttributeFormValues | undefined =
    options.conceptForm.useWatchValue(
      `datasetColumnAttributes.${options.attributeIdx}`,
    );
  return {
    isArray: attribute?.isArray ?? false,
    bucketGrain: attribute?.bucketGrain,
    bucketColumnId: attribute?.mappings.datasetColumn.bucketColumnId,
  };
}

/**
 * Writes a dataset field's shape to the case type form, all three columns
 * together, so a field never keeps a period it no longer has. Called by
 * `ValueShapeFields` when the switch changes and by `PerPeriodFields` when
 * the period or date column changes.
 */
export function writeFormShapeFields(
  options: Readonly<{
    conceptForm: FormType<ConceptFormValues>;
    attributeIdx: number;
    nextShape: FormShapeFields;
  }>,
): void {
  const { conceptForm, nextShape } = options;
  const path = `datasetColumnAttributes.${options.attributeIdx}` as const;
  conceptForm.setFieldValue(`${path}.isArray`, nextShape.isArray);
  conceptForm.setFieldValue(`${path}.bucketGrain`, nextShape.bucketGrain);
  conceptForm.setFieldValue(
    `${path}.mappings.datasetColumn.bucketColumnId`,
    // Every option is one of this dataset's column ids.
    nextShape.bucketColumnId as DatasetColumn.Id | undefined,
  );
}

/**
 * The date and timestamp columns of a dataset field's dataset, as options
 * for its date column picker. Used by `ValueShapeFields`, which starts a
 * period on the first one and passes them to `PerPeriodFields`.
 */
export function useFormDateColumnOptions(
  options: Readonly<{
    conceptForm: FormType<ConceptFormValues>;
    attributeIdx: number;
  }>,
): DateColumnOption[] {
  const datasetId = options.conceptForm.useWatchValue(
    `datasetColumnAttributes.${options.attributeIdx}.mappings.datasetColumn.datasetId`,
  );
  const sourceDatasets = options.conceptForm.useWatchValue("sourceDatasets");
  const sourceDataset = sourceDatasets.find((source) => {
    return source.dataset.id === datasetId;
  });
  return makeDateColumnOptions(sourceDataset?.dataset.columns ?? []);
}

/**
 * The form field that holds which value a dataset field keeps. Passed to
 * `ValueRuleField` by `ValueShapeFields` and `PerPeriodFields`.
 */
export function getFormRuleField(
  options: Readonly<{
    conceptForm: FormType<ConceptFormValues>;
    attributeIdx: number;
  }>,
): UseFieldReturnType<ValuePickerRule.T> {
  return options.conceptForm.getField(
    `datasetColumnAttributes.${options.attributeIdx}.mappings.datasetColumn.valuePickerRuleType`,
  );
}

/**
 * The error the form holds for a dataset field's period, which says the
 * field has no date column. Read by `PerPeriodFields` to show under the date
 * column picker. It clears when `writeFormShapeFields` next writes the field.
 */
export function readFormBucketError(
  options: Readonly<{
    conceptForm: FormType<ConceptFormValues>;
    attributeIdx: number;
  }>,
): string | undefined {
  const error =
    options.conceptForm.errors[
      `datasetColumnAttributes.${options.attributeIdx}.bucketGrain`
    ];
  return typeof error === "string" ? error : undefined;
}
