import type { ConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { FormType } from "@avandar/ui/hooks";

type ProductForm = FormType<ConceptFormValues>;
type Attribute = ConceptFormValues["datasetColumnAttributes"][number];
type Rule = Pick<Attribute["mappings"]["datasetColumn"], "valuePickerRuleType">;

/** Dataset and manual form fields read by the genuine product controls. */
export type MappingValuesProjection = {
  datasetColumnAttributes: ReadonlyArray<
    Pick<Attribute, "isArray" | "allowManualEdit"> & {
      mappings: { datasetColumn: Rule };
    }
  >;
  manualEntryAttributes: ReadonlyArray<
    Pick<Attribute, "id" | "name" | "allowManualEdit" | "isArray">
  >;
  sourceDatasets: ConceptFormValues["sourceDatasets"];
};

/** A path of the product form, as its controls pass it. */
export type MappingFieldPath = Parameters<ProductForm["getInputProps"]>[0];

/** Original input-prop return contract used by the narrow form surface. */
export type MappingInputProps = ReturnType<ProductForm["getInputProps"]>;

/** Checked form projection excluding unrelated live form responsibilities. */
export type MappingFormProjection = Pick<
  ProductForm,
  | "errors"
  | "getInputProps"
  | "setFieldValue"
  | "removeListItem"
  | "insertListItem"
> & {
  useWatchValue: (path: MappingFieldPath) => unknown;
  getField: (path: MappingFieldPath) => {
    getInputProps: () => MappingInputProps;
  };
};
