import { useDebouncedCallback } from "@mantine/hooks";
import type { AvaFieldsForm } from "@/components/forms/AvaForm/AvaForm.types";
import type { ReactNode } from "react";

type Props<FieldKey extends string> = {
  form: AvaFieldsForm<FieldKey>;
  fieldKey: FieldKey;
  onChange: (value: string) => void;

  /** How long to wait after the last change. Waits for nothing if not set. */
  debounceMs: number | undefined;
};

/**
 * Calls a text field's `onChange` when its value changes. Renders nothing.
 * `AvaTextFieldWatchers` renders one for each text field with an `onChange`.
 */
export function AvaTextFieldChangeWatcher<FieldKey extends string>({
  form,
  fieldKey,
  onChange,
  debounceMs,
}: Readonly<Props<FieldKey>>): ReactNode {
  const onDebouncedChange = useDebouncedCallback(onChange, debounceMs ?? 0);
  form.useFieldWatch(fieldKey, ({ value }) => {
    const text = value ?? "";
    if (debounceMs === undefined) {
      onChange(text);
    } else {
      onDebouncedChange(text);
    }
  });
  return null;
}
