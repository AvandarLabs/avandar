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
};

/** Renders the input component matching a field's discriminated schema type. */
export function UnknownAvaInput<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
>(props: Props<FieldSchemaRecord, FieldKey>): JSX.Element | null {
  const { fieldKey, field, parentForm } = props;
  return match(field)
    .with({ type: "text" }, (fieldSchema) => {
      // `AvaTextFieldWatchers` handles the sync and the `onChange` callback
      const {
        key,
        initialValue,
        syncWhileUntouched,
        onChange,
        debounceMs,
        ...textInputProps
      } = fieldSchema;
      return (
        <AvaTextInput
          fieldKey={fieldKey}
          form={parentForm}
          {...textInputProps}
        />
      );
    })
    .with({ type: "select" }, (fieldSchema) => {
      const { key, initialValue, ...selectInputProps } = fieldSchema;
      return (
        <AvaSelectInput
          fieldKey={fieldKey}
          form={parentForm}
          {...selectInputProps}
        />
      );
    })
    .exhaustive(() => {
      return null;
    });
}
