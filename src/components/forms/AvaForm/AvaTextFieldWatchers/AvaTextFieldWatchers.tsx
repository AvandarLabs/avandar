import { objectValues } from "@avandar/utils";
import { Fragment } from "react";
import { AvaTextFieldChangeWatcher } from "@/components/forms/AvaForm/AvaTextFieldWatchers/AvaTextFieldChangeWatcher";
import { AvaTextFieldSync } from "@/components/forms/AvaForm/AvaTextFieldWatchers/AvaTextFieldSync";
import type {
  AvaFieldsForm,
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { StringKeyOf } from "@avandar/utils";
import type { ReactNode } from "react";

type Props<FieldSchemaRecord extends GenericFormSchemaRecord> = {
  form: AvaFieldsForm<StringKeyOf<FieldSchemaRecord>>;
  fields: FieldSchemaRecord;
};

/**
 * Runs the `onChange` and `syncWhileUntouched` of every text field in an
 * `AvaForm`, including fields the form holds but does not show. Renders
 * nothing. A React hook cannot run in a loop, so each field gets components.
 */
export function AvaTextFieldWatchers<
  FieldSchemaRecord extends GenericFormSchemaRecord,
>({ form, fields }: Readonly<Props<FieldSchemaRecord>>): ReactNode {
  return objectValues(fields).map(
    (
      field: FormFieldSchema<
        StringKeyOf<FieldSchemaRecord>,
        ValuesOfFieldRecord<FieldSchemaRecord>
      >,
    ) => {
      if (field.type !== "text") {
        return null;
      }
      const { key, onChange, debounceMs, syncWhileUntouched } = field;
      return (
        <Fragment key={key}>
          {onChange ? (
            <AvaTextFieldChangeWatcher
              form={form}
              fieldKey={key}
              onChange={onChange}
              debounceMs={debounceMs}
            />
          ) : null}
          {syncWhileUntouched ? (
            <AvaTextFieldSync
              // A text field holds a string
              form={
                form as AvaFieldsForm<StringKeyOf<FieldSchemaRecord>, string>
              }
              fieldKey={key}
              {...syncWhileUntouched}
            />
          ) : null}
        </Fragment>
      );
    },
  );
}
