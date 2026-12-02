import { isNumber } from "@avandar/utils";
import { NumberInput } from "@mantine/core";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ReactNode } from "react";

type Props = {
  feature: Extract<AvaMapConfig.AnnotationFeature, { kind: "area" }>;
  onFeatureChange: (feature: AvaMapConfig.AnnotationFeature) => void;
  opacityLabel: string;
};

/** Numeric input for an area annotation's fill opacity. */
export function AnnotationAreaOpacityField({
  feature,
  onFeatureChange,
  opacityLabel,
}: Readonly<Props>): ReactNode {
  return (
    <NumberInput
      label={opacityLabel}
      min={0}
      max={1}
      step={0.05}
      value={feature.opacity}
      onChange={(value) => {
        if (!isNumber(value)) {
          return;
        }
        onFeatureChange({ ...feature, opacity: value });
      }}
    />
  );
}
