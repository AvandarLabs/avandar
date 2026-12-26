import type { SelectData, SelectOption } from "@avandar/ui";
import type { FormType } from "@avandar/ui/hooks";
import type { StringKeyOf } from "@avandar/utils";
import type { HTMLInputAutoCompleteAttribute, ReactNode } from "react";
import type { ExclusifyUnion, UnknownRecord } from "type-fest";

/** For now, forms can only have string values */
export type ValidBaseValueType = string | null;

/** Public type for any form values. */
export type AnyFormValues = Record<string, ValidBaseValueType>;

/** Public type for semantic text type. */
export type SemanticTextType = "email" | "text";

/** Public type for any validation fn. */
export type AnyValidationFn = FieldValidationFn<string, ValidBaseValueType>;

/** Public type for field validation fn. */
export type FieldValidationFn<
  FieldKey extends string,
  FieldValue extends ValidBaseValueType,
> = <FormValues extends AnyFormValues & Record<FieldKey, FieldValue>>(
  value: FieldValue,
  allFormValues: FormValues,
  fieldKey: FieldKey,
) => ReactNode;

/**
 * Convert a record of field schemas to a record mapping the field keys to their
 * value types.
 */
export type ValuesOfFieldRecord<FieldSchemaRecord extends UnknownRecord> = {
  [
    FieldKey in StringKeyOf<FieldSchemaRecord>
  ]: "initialValue" extends keyof FieldSchemaRecord[FieldKey]
    ? FieldSchemaRecord[FieldKey]["initialValue"]
    : never;
};

/** Public type for generic form schema record. */
export type GenericFormSchemaRecord<
  FormValues extends AnyFormValues = AnyFormValues,
> = {
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Holds any field schema; `unknown` makes `ValuesOfFieldRecord` `never` */
  [K in Extract<keyof FormValues, string>]: any;
};

/** Public type for base form field schema. */
export type BaseFormFieldSchema<
  FieldKey extends string,
  FieldValue extends ValidBaseValueType,
> = {
  /** The key of the field. */
  key: FieldKey;

  /** The description of the field. */
  description?: ReactNode;

  /** Whether the field is required. */
  required?: boolean;

  /**
   * The name of the field. This is used for the `name` attribute of the input.
   */
  name?: string;

  /** The label of the field. */
  label?: string;

  /** Whether the field is disabled. */
  disabled?: boolean;

  /**
   * A function to validate the field value.
   * This returns a ReactNode that will displayed as an error message to the
   * user.
   * Returning `undefined` means the field is valid.
   *
   * @param value - The current value of the field.
   * @param allFormValues - The current values of all fields in the form.
   * @param fieldKey - The key of the current field.
   */
  validateFn?: FieldValidationFn<FieldKey, FieldValue>;
};

/** Public type for text field schema. */
export type TextFieldSchema<
  FieldKey extends string,
  FormValues extends AnyFormValues & Record<FieldKey, string>,
> = BaseFormFieldSchema<FieldKey, string> & {
  /** The type of the field. */
  type: "text";

  /** The initial value of the field. */
  initialValue: string;

  /**
   * The semantic type of the field. This controls things like how the Input
   * might render or how it is validated.
   */
  semanticType?: SemanticTextType;
  autoComplete?: HTMLInputAutoCompleteAttribute;
  placeholder?: string;

  /**
   * Whether to sync the value of this field to another field. This is useful
   * when you have two fields that are related (e.g. Name and Preferred Name),
   * so you want to keep them in sync.
   *
   * But once the user edits this field, the sync should stop.
   */
  syncWhileUntouched?: {
    /**
     * The field key to sync from. This must be a valid key from the full
     * `fields` record that is passed to the `BasicForm` component.
     */
    syncFrom: StringKeyOf<FormValues>;

    /**
     * If you don't want the sync to be an exact copy of the `syncFrom` field,
     * you can provide a transform function to modify the value.
     */
    transform?: (value: string) => string;
  };

  /**
   * How long to wait after the field's last change before calling `onChange`,
   * in milliseconds. Set it when `onChange` is expensive, such as a request.
   * The form itself holds each keystroke immediately.
   */
  debounceMs?: number;

  /**
   * Called when the field's value changes, whether the user typed it or it
   * was synced from another field.
   */
  onChange?: (value: string) => void;

  /**
   * Content rendered at the input's trailing edge, such as a status icon.
   * Unlike most schema props, this is read on every render, so it can change
   * after the form mounts.
   */
  rightSection?: ReactNode;

  /**
   * An error to show under the input. This is read on every render. When
   * defined, it takes precedence over any error from `validateFn`.
   */
  error?: ReactNode;

  /**
   * Wraps the input element, which lets a field render content directly
   * under the input and above its error. This is read on every render.
   */
  inputContainer?: (children: ReactNode) => ReactNode;
};

/** Public type for value of select data. */
export type ValueOfSelectData<Data extends SelectData<string>> =
  Data extends SelectData<infer T extends string> ? T : never;

/** Public type for select field schema. */
export type SelectFieldSchema<
  FieldKey extends string,
  Data extends SelectData<string>,
> = BaseFormFieldSchema<FieldKey, ValueOfSelectData<Data>> & {
  /** The type of the field. */
  type: "select";

  /** The initial value of the field. */
  initialValue: ValueOfSelectData<Data> | null;

  /** The data for the select field. */
  data: Data;

  /** The function to call when the field value changes. */
  onChange?: (
    value: ValueOfSelectData<Data> | null,
    option: SelectOption<ValueOfSelectData<Data>>,
  ) => void;
};

/**
 * A schema for a form field.
 *
 * The `FormFieldKey` generic represents any valid key in the entire form.
 */
export type FormFieldSchema<
  FieldKey extends string,
  FormValues extends AnyFormValues & Record<FieldKey, ValidBaseValueType>,
> = ExclusifyUnion<
  | TextFieldSchema<FieldKey, FormValues & Record<FieldKey, string>>
  | SelectFieldSchema<FieldKey, SelectData<string>>
>;

/**
 * The form operations that `AvaForm` hands to its inputs, in place of the
 * whole `FormType`. An input can only name the fields in `FieldKey`, and can
 * only write a `FieldValue`.
 *
 * `FieldValue` is `never` until a field's schema type says what the field
 * holds, so a component can pass the form on, bind an input, or watch a field,
 * but cannot write to it. Only `AvaTextFieldSync` writes, through a form that
 * takes strings.
 */
export type AvaFieldsForm<
  FieldKey extends string,
  FieldValue extends ValidBaseValueType = never,
> = {
  /** The props that bind an input element to a field. */
  getInputProps: (
    fieldKey: FieldKey,
  ) => ReturnType<FormType<AnyFormValues>["getInputProps"]>;

  /** Whether the user has interacted with a field. */
  isTouched: (fieldKey: FieldKey) => boolean;

  /**
   * Writes a field's value. `forceUpdate: false` re-renders only the inputs
   * and components subscribed to the field.
   */
  setFieldValue: (
    fieldKey: FieldKey,
    value: FieldValue,
    options?: { forceUpdate: boolean },
  ) => void;

  /** Runs a callback each time a field's value changes. This is a hook. */
  useFieldWatch: (
    fieldKey: FieldKey,
    onFieldChange: (payload: {
      value: ValidBaseValueType;
      previousValue: ValidBaseValueType;
    }) => void,
  ) => void;
};

/** Public type for ava form ref. */
export type AvaFormRef<FormValues extends AnyFormValues> = {
  getForm: () => FormType<FormValues>;
  getFormValues: () => FormValues;
  getFormNode: () => HTMLFormElement | null;
};
