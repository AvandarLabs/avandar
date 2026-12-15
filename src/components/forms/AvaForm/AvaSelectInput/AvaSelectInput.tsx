import { Select } from "@avandar/ui";
import type { AvaFieldsForm } from "@/components/forms/AvaForm/AvaForm.types";
import type { SelectOption, SelectProps } from "@avandar/ui";

type Props<FieldKey extends string, FieldValue extends string> = {
  fieldKey: FieldKey;

  /** The form that holds this field */
  form: AvaFieldsForm<FieldKey, FieldValue | null>;
  onChange?: (
    value: FieldValue | null,
    option: SelectOption<FieldValue>,
  ) => void;
} & Omit<SelectProps<FieldValue>, "onChange" | "form">;

/** Renders ava select input. */
export function AvaSelectInput<
  FieldKey extends string,
  FieldValue extends string,
>({
  fieldKey,
  data,
  form,
  onChange,
  ...props
}: Props<FieldKey, FieldValue>): JSX.Element {
  const onValueChange = (
    value: FieldValue | null,
    option: SelectOption<FieldValue>,
  ) => {
    if (onChange) {
      onChange(value, option);
    }
    form.setFieldValue(fieldKey, value);
  };

  return (
    <Select
      {...form.getInputProps(fieldKey)}
      {...props}
      data={data}
      onChange={onValueChange}
    />
  );
}
