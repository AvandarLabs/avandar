import { Select } from "@avandar/ui";
import { SegmentedControl } from "@mantine/core";
import { vizSettingControlLabel } from "$/copy/vizSettingControlLabel/vizSettingControlLabel";
import type { ControlSpec } from "$/models/vizs/VizSettingDescriptors.types";
import type { ReactNode } from "react";

type ChoiceSpec = Extract<ControlSpec, { kind: "segmented" | "select" }>;

type Props = {
  label: string;
  spec: ChoiceSpec;
  value: unknown;
  onChange: (nextValue: unknown) => void;
};

/** Renders segmented or dropdown option controls for `Control`. */
export function ChoiceControl({
  label,
  spec,
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  const options = spec.options.map((option) => {
    return {
      value: option.value,
      label: vizSettingControlLabel(option.label),
    };
  });

  if (spec.kind === "segmented") {
    return (
      <SegmentedControl
        aria-label={label}
        fullWidth
        data={options}
        value={typeof value === "string" ? value : (spec.defaultValue ?? "")}
        onChange={onChange}
      />
    );
  }

  return (
    <Select
      label={label}
      data={options}
      value={typeof value === "string" ? value : null}
      onChange={(nextValue) => {
        onChange(nextValue ?? undefined);
      }}
    />
  );
}
