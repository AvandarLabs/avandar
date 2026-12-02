import { TextInput } from "@mantine/core";
import { Select } from "../../inputs/Select/Select";
import type { SelectData } from "../../inputs/Select/Select";

type Props = {
  value: string | null | undefined;
  choices?: SelectData<string>;
  onChange: (value: string) => void;
};

/** Renders the editable control for `TextValueItem` (select or text input). */
export function EditableTextValueItem({
  value,
  choices,
  onChange,
}: Props): JSX.Element {
  if (choices) {
    return (
      <Select
        defaultValue={value ?? ""}
        data={choices}
        onChange={(newValue) => {
          return onChange(newValue ?? "");
        }}
      />
    );
  }

  return (
    <TextInput
      defaultValue={value ?? ""}
      onChange={(event) => {
        return onChange(event.currentTarget.value);
      }}
    />
  );
}
