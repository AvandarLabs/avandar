import { Text } from "@mantine/core";
import { UnknownAvaInput } from "@/components/forms/AvaForm/UnknownAvaInput";
import type {
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { FormType } from "@avandar/ui/hooks";
import type { StringKeyOf } from "@avandar/utils";
import type { ReactElement, ReactNode } from "react";

type Props<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
> = {
  form: FormType<FormValues>;
  fields: FieldSchemaRecord;
  improvedFields: FieldSchemaRecord;
  formElements: ReadonlyArray<FieldKey | ReactElement | null | undefined>;
  introContent?: ReactNode;
  outroContent?: ReactNode;
};

/**
 * Returns `hydratedField` with live status props (`rightSection`, `error`, and
 * `inputContainer`) copied from `latestField` for text inputs.
 */
function _withLiveTextFieldProps<
  FieldKey extends string,
  FormValues extends ValuesOfFieldRecord<GenericFormSchemaRecord>,
>({
  hydratedField,
  latestField,
}: Readonly<{
  hydratedField: FormFieldSchema<FieldKey, FormValues>;
  latestField: FormFieldSchema<FieldKey, FormValues>;
}>): FormFieldSchema<FieldKey, FormValues> {
  if (hydratedField.type !== "text" || latestField.type !== "text") {
    return hydratedField;
  }
  return {
    ...hydratedField,
    rightSection: latestField.rightSection,
    error: latestField.error,
    inputContainer: latestField.inputContainer,
  };
}

/** Renders the intro, ordered inputs, layout nodes, and outro in `AvaForm`. */
export function AvaFormElementList<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(props: Props<FieldSchemaRecord, FieldKey, FormValues>): ReactNode {
  const { form, fields, improvedFields, formElements } = props;
  const { introContent, outroContent } = props;
  return (
    <>
      {typeof introContent === "string" ? (
        <Text>{introContent}</Text>
      ) : (
        introContent
      )}
      {formElements.map((formElement) => {
        if (typeof formElement !== "string") {
          return formElement;
        }
        if (!(formElement in improvedFields)) {
          return <Text key={formElement}>{formElement}</Text>;
        }
        const fieldKey = formElement as FieldKey;
        const field = _withLiveTextFieldProps<FieldKey, FormValues>({
          hydratedField: improvedFields[fieldKey]!,
          latestField: fields[fieldKey]!,
        });
        return (
          <UnknownAvaInput
            key={field.key}
            fieldKey={field.key}
            parentForm={form}
            fields={improvedFields}
            field={field}
          />
        );
      })}
      {typeof outroContent === "string" ? (
        <Text>{outroContent}</Text>
      ) : (
        outroContent
      )}
    </>
  );
}
