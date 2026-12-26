import { ColorInput, Switch } from "@mantine/core";
import { ScalarControl } from "@/components/VisualizationContainer/VizSettingsForm/Control/ScalarControl";
import { CHART_COLOR_SWATCHES } from "@/lib/ui/viz/ChartConstants";
import type { ControlSpec } from "$/models/vizs/VizSettingDescriptors.types";
import type { ReactNode } from "react";

type PrimitiveSpec = Extract<
  ControlSpec,
  { kind: "switch" | "color" | "number" | "text" }
>;

type Props = {
  label: string;
  spec: PrimitiveSpec;
  value: unknown;
  onChange: (nextValue: unknown) => void;
};

/** Renders switch, color, number, or text inputs for `Control`. */
export function PrimitiveControl({
  label,
  spec,
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  if (spec.kind === "switch") {
    return (
      <Switch
        label={label}
        checked={value === true}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
      />
    );
  }
  if (spec.kind === "color") {
    return (
      <ColorInput
        label={label}
        value={typeof value === "string" ? value : ""}
        swatches={[...(spec.swatches ?? CHART_COLOR_SWATCHES)]}
        withEyeDropper={false}
        format="hex"
        onChange={(nextColor) => {
          onChange(nextColor === "" ? undefined : nextColor);
        }}
      />
    );
  }
  return (
    <ScalarControl
      label={label}
      spec={spec}
      value={value}
      onChange={onChange}
    />
  );
}
