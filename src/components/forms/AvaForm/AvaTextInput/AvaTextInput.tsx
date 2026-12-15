import { isDefined, objectKeys, prop } from "@avandar/utils";
import { TextInput } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import type {
  AvaFieldsForm,
  GenericFormSchemaRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { StringKeyOf } from "@avandar/utils";
import type { TextInputProps } from "@mantine/core";
import type { ChangeEvent } from "react";

type SyncedField<FieldSchemaRecord extends GenericFormSchemaRecord> = {
  fieldKey: StringKeyOf<FieldSchemaRecord>;
  transform: ((value: string) => string) | undefined;
  isDebounced: boolean;
  debounceMs: number;
  onChange?: ((value: string) => void) | undefined;
};

type Props<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
> = {
  fieldKey: FieldKey;

  /** The form that holds this field and any fields that sync from it */
  form: AvaFieldsForm<StringKeyOf<FieldSchemaRecord>, string>;

  /** The record of all field schemas */
  fields: FieldSchemaRecord;
  debounceMs?: number;
  onChange?: (value: string) => void;
} & Omit<TextInputProps, "onChange" | "form">;

function _findFieldsSyncedFrom<
  FieldSchemaRecord extends GenericFormSchemaRecord,
>(
  fields: FieldSchemaRecord,
  sourceFieldKey: string,
): Array<SyncedField<FieldSchemaRecord>> {
  return objectKeys(fields)
    .map((otherFieldKey) => {
      const otherField = fields[otherFieldKey]!;
      if (otherField.syncWhileUntouched?.syncFrom !== sourceFieldKey) {
        return undefined;
      }
      return {
        fieldKey: otherFieldKey,
        transform: otherField.syncWhileUntouched?.transform,
        isDebounced: otherField.debounceMs !== undefined,
        debounceMs: otherField.debounceMs ?? 0,
        onChange: otherField.onChange,
      };
    })
    .filter(isDefined);
}

function _applySyncedFieldUpdates<
  FieldSchemaRecord extends GenericFormSchemaRecord,
>(
  form: AvaFieldsForm<StringKeyOf<FieldSchemaRecord>, string>,
  fieldsToSyncTo: ReadonlyArray<SyncedField<FieldSchemaRecord>>,
  newValue: string,
  onDebouncedSync: (
    syncedValue: string,
    syncedField: SyncedField<FieldSchemaRecord>,
  ) => void,
): void {
  fieldsToSyncTo.forEach((syncedField) => {
    if (form.isTouched(syncedField.fieldKey)) {
      return;
    }
    const nextValue = syncedField.transform
      ? syncedField.transform(newValue)
      : newValue;
    form.setFieldValue(syncedField.fieldKey, nextValue);
    if (syncedField.isDebounced) {
      onDebouncedSync(nextValue, syncedField);
    } else {
      syncedField.onChange?.(nextValue);
    }
  });
}

function useAvaTextInputChangeHandler<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
>(params: {
  fieldKey: FieldKey;
  form: AvaFieldsForm<StringKeyOf<FieldSchemaRecord>, string>;
  fieldsToSyncTo: ReadonlyArray<SyncedField<FieldSchemaRecord>>;
  debounceMs: number | undefined;
  onChange: ((value: string) => void) | undefined;
  formOnChange: (event: ChangeEvent<HTMLInputElement>) => void;
}): (event: ChangeEvent<HTMLInputElement>) => void {
  const { fieldKey, form, fieldsToSyncTo, debounceMs, onChange, formOnChange } =
    params;
  const onDebouncedValue = useDebouncedCallback((value: string) => {
    onChange?.(value);
    form.setFieldValue(fieldKey, value);
  }, debounceMs ?? 0);
  const onDebouncedSync = useDebouncedCallback(
    (syncedValue: string, syncedField: SyncedField<FieldSchemaRecord>) => {
      syncedField.onChange?.(syncedValue);
    },
    Math.max(...fieldsToSyncTo.map(prop("debounceMs"))),
  );

  return (event: ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value;
    _applySyncedFieldUpdates(form, fieldsToSyncTo, newValue, onDebouncedSync);
    if (debounceMs !== undefined) {
      onDebouncedValue(newValue);
    } else {
      onChange?.(newValue);
      formOnChange(event);
    }
  };
}

/** Text input wired to AvaForm state, debouncing, and field syncing. */
export function AvaTextInput<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
>({
  fieldKey,
  form,
  debounceMs,
  fields,
  onChange,
  error,
  ...props
}: Props<FieldSchemaRecord, FieldKey>): JSX.Element {
  const formInputProps = form.getInputProps(fieldKey);
  const fieldsToSyncTo = _findFieldsSyncedFrom(fields, fieldKey);
  const onInputChange = useAvaTextInputChangeHandler({
    fieldKey,
    form,
    fieldsToSyncTo,
    debounceMs,
    onChange,
    formOnChange: formInputProps.onChange,
  });

  return (
    <TextInput
      {...formInputProps}
      {...props}
      error={error ?? formInputProps.error}
      name={props.name ?? fieldKey}
      onChange={onInputChange}
    />
  );
}
