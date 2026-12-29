import { NumberInput, TextInput } from "@mantine/core";
import type { ControlSpec } from "$/models/vizs/VizSettingDescriptors.types";
import type { ReactNode } from "react";

type ScalarSpec = Extract<ControlSpec, { kind: "number" | "text" }>;

type Props = {
  label: string;
  spec: ScalarSpec;
  value: unknown;
  onChange: (nextValue: unknown) => void;
};

/** Renders number or text input widgets for `Control`. */
export function ScalarControl({
  label,
  spec,
  value,
  onChange,
}: Readonly<Props>): ReactNode {
  if (spec.kind === "number") {
    return (
      <NumberInput
        label={label}
        value={typeof value === "number" ? value : ""}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        suffix={spec.unit !== undefined ? ` ${spec.unit}` : undefined}
        onChange={(nextNumber) => {
          onChange(typeof nextNumber === "number" ? nextNumber : undefined);
        }}
      />
    );
  }
  return (
    <TextInput
      label={label}
      value={typeof value === "string" ? value : ""}
      placeholder={spec.placeholder}
      onChange={(event) => {
        const nextText = event.currentTarget.value;
        onChange(nextText === "" ? undefined : nextText);
      }}
    />
  );
}
