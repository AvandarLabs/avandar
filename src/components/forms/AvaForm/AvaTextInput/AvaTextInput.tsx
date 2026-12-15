import { isDefined, objectKeys, prop } from "@avandar/utils";
import { TextInput } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import type {
  GenericFormSchemaRecord,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { FormType } from "@avandar/ui/hooks";
import type { ObjectPaths, PathValue, StringKeyOf } from "@avandar/utils";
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
  FieldKey extends string,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, string>,
> = {
  fieldKey: FieldKey;

  /** The form instance, returned by `useForm` */
  form: FormType<FormValues>;

  /** The record of all field schemas */
  fields: FieldSchemaRecord;
  debounceMs?: number;
  onChange?: (value: FormValues[FieldKey]) => void;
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
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(
  form: FormType<FormValues>,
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
    form.setFieldValue(
      syncedField.fieldKey as unknown as ObjectPaths<FormValues>,
      nextValue as PathValue<FormValues, ObjectPaths<FormValues>>,
    );
    if (syncedField.isDebounced) {
      onDebouncedSync(nextValue, syncedField);
    } else {
      syncedField.onChange?.(nextValue);
    }
  });
}

type UseAvaTextInputChangeHandlerOptions<
  FieldKey extends string,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, string>,
> = {
  fieldKey: FieldKey;
  form: FormType<FormValues>;
  fieldsToSyncTo: ReadonlyArray<SyncedField<FieldSchemaRecord>>;
  debounceMs: number | undefined;
  onChange: ((value: FormValues[FieldKey]) => void) | undefined;
  formOnChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

function useAvaTextInputChangeHandler<
  FieldKey extends string,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, string>,
>(
  params: UseAvaTextInputChangeHandlerOptions<
    FieldKey,
    FieldSchemaRecord,
    FormValues
  >,
): (event: ChangeEvent<HTMLInputElement>) => void {
  const { fieldKey, form, fieldsToSyncTo, debounceMs, onChange, formOnChange } =
    params;
  const onDebouncedValue = useDebouncedCallback(
    (value: FormValues[FieldKey]) => {
      onChange?.(value);
      form.setFieldValue(
        fieldKey as unknown as ObjectPaths<FormValues>,
        value as PathValue<FormValues, ObjectPaths<FormValues>>,
      );
    },
    debounceMs ?? 0,
  );
  const onDebouncedSync = useDebouncedCallback(
    (syncedValue: string, syncedField: SyncedField<FieldSchemaRecord>) => {
      syncedField.onChange?.(syncedValue);
    },
    Math.max(...fieldsToSyncTo.map(prop("debounceMs"))),
  );

  return (event: ChangeEvent<HTMLInputElement>) => {
    const newValue = event.target.value as FormValues[FieldKey];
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
  FieldKey extends string,
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord> &
    Record<FieldKey, string>,
>({
  fieldKey,
  form,
  debounceMs,
  fields,
  onChange,
  error,
  ...props
}: Props<FieldKey, FieldSchemaRecord, FormValues>): JSX.Element {
  const formInputProps = form.getInputProps(
    fieldKey as unknown as ObjectPaths<FormValues>,
  );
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
      key={form.key(fieldKey as unknown as ObjectPaths<FormValues>)}
      {...formInputProps}
      {...props}
      error={error ?? formInputProps.error}
      name={props.name ?? fieldKey}
      onChange={onInputChange}
    />
  );
}
