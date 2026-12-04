import { Text } from "../../graphics-common/Text";
import { FIGURE_SIZE } from "./MetricCounter.constants";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = {
  options: MetricFigureData;
  /** Every counter state the figure passes through, for the fit check. */
  envelopeTexts: readonly string[] | undefined;
  roughness: "rough-pill" | undefined;
};

/**
 * Draws the counting figure with its unit. The fit check measures every
 * counter state against the figure band and keeps the classic width rule.
 */
export function MetricValue({
  options,
  envelopeTexts,
  roughness,
}: Readonly<Props>): ReactNode {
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
