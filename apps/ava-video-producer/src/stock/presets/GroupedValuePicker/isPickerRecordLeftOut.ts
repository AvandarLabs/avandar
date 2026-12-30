import type { Input } from "./GroupedValuePicker.schema";

/** Whether the counting rule leaves this record out. */
export function isPickerRecordLeftOut({
  input,
  value,
}: Readonly<{ input: Input; value: number | null }>): boolean {
  return (
    value === null &&
    input.rule === "most-frequent" &&
    input.nullPolicy === "exclude-from-mode"
  );
}
