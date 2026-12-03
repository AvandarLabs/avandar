import { match } from "ts-pattern";
import { AvaSelectInput } from "@/components/forms/AvaForm/AvaSelectInput/AvaSelectInput";
import { AvaTextInput } from "@/components/forms/AvaForm/AvaTextInput/AvaTextInput";
import type {
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValidBaseValueType,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { SelectData } from "@avandar/ui";
import type { FormType } from "@avandar/ui/hooks";

type Props<
  FieldKey extends string,
  FieldValue extends ValidBaseValueType,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, FieldValue>,
> = {
  fieldKey: FieldKey;

  /** The field schema representing this input */
  field: FormFieldSchema<FieldKey, FormValues>;

  /** The form instance, returned by `useForm` */
  parentForm: FormType<FormValues>;

  /** The record of all field schemas */
  fields: FieldSchemaRecord;
};

/** Renders the input component matching a field's discriminated schema type. */
export function UnknownAvaInput<
  FieldKey extends string,
  FieldValue extends string,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, FieldValue>,
>(
  props: Props<FieldKey, FieldValue, FieldSchemaRecord, FormValues>,
): JSX.Element | null {
  const { fieldKey, fields, field, parentForm } = props;
  return match(field)
    .with({ type: "text" }, (fieldSchema) => {
      const { key, syncWhileUntouched, initialValue, ...textInputProps } =
        fieldSchema;
      return (
        <AvaTextInput
          fieldKey={fieldKey}
          fields={fields}
          form={parentForm}
          {...textInputProps}
        />
      );
    })
    .with({ type: "select" }, (fieldSchema) => {
      const { key, data, ...selectInputProps } = fieldSchema;
      return (
        <AvaSelectInput
          fieldKey={fieldKey}
          fields={fields}
          form={parentForm}
          data={data as SelectData<FormValues[FieldKey]>}
          {...selectInputProps}
        />
      );
    })
    .exhaustive(() => {
      return null;
    });
}
