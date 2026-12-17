import { Select } from "@avandar/ui";
import type { AvaFieldsForm } from "@/components/forms/AvaForm/AvaForm.types";
import type { SelectData, SelectOption, SelectProps } from "@avandar/ui";

type Props<FieldKey extends string, FieldValue extends string> = {
  fieldKey: FieldKey;

  /** The form that holds this field */
  form: AvaFieldsForm<FieldKey>;

  /**
   * Called when the value changes. When the value is cleared, `option` is the
   * one that was cleared.
   */
  onChange?: (
    value: FieldValue | null,
    option: SelectOption<FieldValue>,
  ) => void;
} & Omit<SelectProps<FieldValue>, "value" | "onChange" | "form">;

function _findSelectOption<FieldValue extends string>(
  options: Readonly<{ data: SelectData<FieldValue>; value: string | null }>,
): SelectOption<FieldValue> | undefined {
  return options.data
    .flatMap((item) => {
      return typeof item === "object" && "items" in item ? item.items : [item];
    })
    .map((item) => {
      return typeof item === "object" ? item : { value: item, label: item };
    })
    .find((option) => {
      return option.value === options.value;
    });
}

/** The select for one of an `AvaForm`'s select fields. */
export function AvaSelectInput<
  FieldKey extends string,
  FieldValue extends string,
>({
  fieldKey,
  data = [],
  form,
  onChange,
  ...props
}: Readonly<Props<FieldKey, FieldValue>>): JSX.Element {
  form.useFieldWatch(fieldKey, ({ value, previousValue }) => {
    const option = _findSelectOption({
      data,
      value: value ?? previousValue,
    });
    if (option) {
      onChange?.(value === null ? null : option.value, option);
    }
  });

  return <Select {...form.getInputProps(fieldKey)} {...props} data={data} />;
}
