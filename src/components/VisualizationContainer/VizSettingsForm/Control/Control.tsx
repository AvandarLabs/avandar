import { ChoiceControl } from "@/components/VisualizationContainer/VizSettingsForm/Control/ChoiceControl";
import { ColumnPickerControl } from "@/components/VisualizationContainer/VizSettingsForm/Control/ColumnPickerControl";
import { PrimitiveControl } from "@/components/VisualizationContainer/VizSettingsForm/Control/PrimitiveControl";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { ControlSpec } from "$/models/vizs/VizSettingDescriptors.types";
import type { ReactNode } from "react";

type Props = {
  /** Display label for the control. */
  label: string;
  /** Specification describing which widget to render. */
  spec: ControlSpec;
  /** Current value of the setting this control edits. */
  value: unknown;
  /** Called with the new value when the user edits the control. */
  onChange: (nextValue: unknown) => void;
  /**
   * Columns available for `columnPicker` controls. Required when
   * `spec.kind === "columnPicker"`; ignored otherwise.
   */
  fields?: readonly QueryResult.ColumnWithId[];
};

/**
 * Render a single Mantine widget for a {@link ControlSpec}. The form
 * layer renders one of these per {@link SettingDescriptor} it
 * processes.
 */
export function Control({
  label,
  spec,
  value,
  onChange,
  fields = [],
}: Props): ReactNode {
  if (spec.kind === "columnPicker") {
    return (
      <ColumnPickerControl
        label={label}
        fields={fields}
        dataType={spec.dataType}
        value={typeof value === "string" ? value : undefined}
        onChange={onChange}
      />
    );
  }
  if (spec.kind === "segmented" || spec.kind === "select") {
    return (
      <ChoiceControl
        label={label}
        spec={spec}
        value={value}
        onChange={onChange}
      />
    );
  }
  return (
    <PrimitiveControl
      label={label}
      spec={spec}
      value={value}
      onChange={onChange}
    />
  );
}
