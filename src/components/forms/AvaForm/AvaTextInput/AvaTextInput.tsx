import { TextInput } from "@mantine/core";
import type { AvaFieldsForm } from "@/components/forms/AvaForm/AvaForm.types";
import type { TextInputProps } from "@mantine/core";

type Props<FieldKey extends string> = {
  fieldKey: FieldKey;

  /** The form that holds this field */
  form: AvaFieldsForm<FieldKey>;
} & Omit<TextInputProps, "value" | "onChange" | "form">;

/** The text input for one of an `AvaForm`'s text fields. */
export function AvaTextInput<FieldKey extends string>({
  fieldKey,
  form,
  error,
  ...props
}: Readonly<Props<FieldKey>>): JSX.Element {
  const formInputProps = form.getInputProps(fieldKey);

  return (
    <TextInput
      {...formInputProps}
      {...props}
      error={error ?? formInputProps.error}
      name={props.name ?? fieldKey}
    />
  );
}
