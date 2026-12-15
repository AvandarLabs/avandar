import { match } from "ts-pattern";
import { AvaSelectInput } from "@/components/forms/AvaForm/AvaSelectInput/AvaSelectInput";
import { AvaTextInput } from "@/components/forms/AvaForm/AvaTextInput/AvaTextInput";
import type {
  AvaFieldsForm,
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { StringKeyOf } from "@avandar/utils";

type Props<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
> = {
  fieldKey: FieldKey;

  /** The field schema representing this input */
  field: FormFieldSchema<FieldKey, ValuesOfFieldRecord<FieldSchemaRecord>>;

  /** The form that holds this field */
  parentForm: AvaFieldsForm<StringKeyOf<FieldSchemaRecord>>;

  /** The record of all field schemas */
  fields: FieldSchemaRecord;
};

/** Renders the input component matching a field's discriminated schema type. */
export function UnknownAvaInput<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
>(props: Props<FieldSchemaRecord, FieldKey>): JSX.Element | null {
  const { fieldKey, fields, field, parentForm } = props;
  return match(field)
    .with({ type: "text" }, (fieldSchema) => {
      const { key, syncWhileUntouched, initialValue, ...textInputProps } =
        fieldSchema;
      return (
        <AvaTextInput
          fieldKey={fieldKey}
          fields={fields}
          // A text field holds a string, and so do the fields that sync from it
          form={
            parentForm as AvaFieldsForm<StringKeyOf<FieldSchemaRecord>, string>
          }
          {...textInputProps}
        />
      );
    })
    .with({ type: "select" }, (fieldSchema) => {
      const { key, initialValue, ...selectInputProps } = fieldSchema;
      return (
        <AvaSelectInput
          fieldKey={fieldKey}
          // A select field holds one of its options, or `null` when cleared
          form={
            parentForm as AvaFieldsForm<
              StringKeyOf<FieldSchemaRecord>,
              string | null
            >
          }
          {...selectInputProps}
        />
      );
    })
    .exhaustive(() => {
      return null;
    });
}
