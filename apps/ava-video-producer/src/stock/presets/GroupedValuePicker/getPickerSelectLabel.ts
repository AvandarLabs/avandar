import { propEq } from "@avandar/utils";
import { controls } from "./GroupedValuePicker.controls";
import type { Input } from "./GroupedValuePicker.schema";

/** The words the controls use for the chosen rule or missing-value policy. */
export function getPickerSelectLabel({
  input,
  path,
}: Readonly<{ input: Input; path: "rule" | "nullPolicy" }>): string {
  const control = controls.find(propEq("path", path));
  if (control?.kind !== "select" || !("options" in control)) {
    throw new Error("Picker select control is missing.");
  }
  const option = control.options.find(propEq("value", input[path]));
  if (!option) {
    throw new Error("Picker select option is missing.");
  }
  return option.label.message;
}
