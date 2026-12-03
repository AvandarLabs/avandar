import { Text } from "../../graphics-common/Text";
import { FIGURE_SIZE } from "./MetricCounter.constants";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

/** Renders the metric value. */
export function MetricValue({
  options,
  envelopeTexts,
  roughness,
}: Readonly<{
  options: MetricFigureData;
  envelopeTexts: readonly string[] | undefined;
  roughness: "rough-pill" | undefined;
}>): ReactNode {
  const unit = options.input.unit;
  return (
    <Text
      role="figure"
      x={165}
      y={301}
      size={FIGURE_SIZE}
      fit={{
        slotId: "value",
        fieldPath: ["value"],
        width: 624,
        envelopeTexts,
        bounds: { x: 165, y: 200, width: 624, height: 126 },
        classicReference: { fontId: "arial", fontSize: 103 },
        classicValidation: {
          policy: "target",
          text: `${options.input.value.toLocaleString("en-US")}${unit}`,
        },
        unsupportedGeometry: roughness,
      }}
    >
      {`${options.value.toLocaleString("en-US")}${unit}`}
    </Text>
  );
}
