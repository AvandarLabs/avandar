import { objectKeys, objectValues } from "@avandar/utils";
import { match } from "ts-pattern";
import { hydrateTextFieldSchema } from "@/components/forms/AvaForm/AvaTextInput/hydrateTextFieldSchema";
import type {
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValidBaseValueType,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { FormRulesRecord, UseFormInput } from "@avandar/ui/hooks";
import type { StringKeyOf } from "@avandar/utils";

/** Localized error copy when a field validator receives a non-string. */
export type AvaFormValidationCopy = {
  nonStringText: string;
  nonStringSelect: string;
};

/** Hydrates field schemas with semantic defaults and built-in validators. */
export function hydrateAvaFormFields<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(fields: FieldSchemaRecord): FieldSchemaRecord {
  const newFields = {} as FieldSchemaRecord;
  objectKeys(fields).forEach((fieldKey) => {
    const field = fields[fieldKey]! as FormFieldSchema<FieldKey, FormValues>;
    const improvedField = match(field)
      .with({ type: "text" }, (fieldSchema) => {
        return hydrateTextFieldSchema(fieldSchema);
      })
      .with({ type: "select" }, (fieldSchema) => {
        return fieldSchema;
      })
      .exhaustive(() => {
        return field;
      });

    /* oxlint-disable-next-line typescript/no-explicit-any --
       TypeScript cannot assign to a generic record's indexed field */
    newFields[fieldKey] = improvedField as any;
  });
  return newFields;
}

function _buildFieldValidator<
  FieldKey extends string,
  FormValues extends ValuesOfFieldRecord<GenericFormSchemaRecord>,
>({
  field,
  copy,
}: Readonly<{
  field: FormFieldSchema<FieldKey, FormValues>;
  copy: Readonly<AvaFormValidationCopy>;
}>): FormRulesRecord<FormValues, FormValues>[FieldKey] {
  return ((value, allFormValues, currentFieldKey) => {
    return match(field.type)
      .with("text", () => {
        if (!field.validateFn) {
          return undefined;
        }
        return typeof value === "string"
          ? field.validateFn(
              value,
              allFormValues,
              /* oxlint-disable-next-line avandar/no-double-assertion --
                 The form library passes the key of the field being validated as
                 a path string. TypeScript cannot prove that path is this
                 validator's FieldKey, which the validator is attached under by
                 construction. */
              currentFieldKey as unknown as FieldKey,
            )
          : copy.nonStringText;
      })
      .with("select", () => {
        if (!field.validateFn) {
          return undefined;
        }
        return typeof value === "string"
          ? field.validateFn(
              value,
              allFormValues,
              /* oxlint-disable-next-line avandar/no-double-assertion --
                 The form library passes the key of the field being validated as
                 a path string. TypeScript cannot prove that path is this
                 validator's FieldKey, which the validator is attached under by
                 construction. */
              currentFieldKey as unknown as FieldKey,
            )
          : copy.nonStringSelect;
      })
      .exhaustive(() => {
        return undefined;
      });
  }) as FormRulesRecord<FormValues, FormValues>[FieldKey];
}

/** Builds the `useForm` initializer object from hydrated field schemas. */
export function buildAvaFormInitializer<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(
  improvedFields: FieldSchemaRecord,
  copy: Readonly<AvaFormValidationCopy>,
): UseFormInput<FormValues> {
  const initValues = {} as Record<FieldKey, ValidBaseValueType>;
  const validations = {} as FormRulesRecord<FormValues, FormValues>;
  const anyFieldRequiresSync = objectValues(improvedFields).some((field) => {
    return field.type === "text" && field.syncWhileUntouched;
  });

  objectKeys(improvedFields).forEach((objFieldKey) => {
    const fieldKey = objFieldKey as FieldKey;
    const field = improvedFields[fieldKey]! as FormFieldSchema<
      FieldKey,
      FormValues
    >;
    initValues[fieldKey] = field.initialValue;
    if (field.validateFn) {
      validations[fieldKey] = _buildFieldValidator({ field, copy });
    }
  });

  return {
    initialValues: initValues,
    validate: validations,
    touchTrigger: anyFieldRequiresSync
      ? ("focus" as const)
      : ("change" as const),
  } as UseFormInput<FormValues>;
}
