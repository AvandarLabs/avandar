import { Text } from "../../graphics-common/Text";
import { getMetricCounterValueSlot } from "../../presets/MetricCounter/getMetricCounterTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MetricSamplePill } from "./MetricSamplePill";
import { MetricValue } from "./MetricValue";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = MetricFigureData;

/** Renders the metric figure layer for MetricCounter. */
export function MetricFigure(options: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const roughness = theme.semantic.sketch.box.roughness
    ? ("rough-pill" as const)
    : undefined;
  const labelTop =
    135 +
    (theme.components.Panel.strokeWidth * theme.semantic.stroke.scale) / 2;
  // Every legal counter state is a witness, not only the sampled frames.
  const { envelopeTexts } = getMetricCounterValueSlot({
    input: options.input,
    theme,
  });
  return (
    <>
      <Text
        x={170}
        y={185}
        fill={options.color.textMuted}
        fit={{
          slotId: "label",
          fieldPath: ["label"],
          width: 620,
          bounds: { x: 170, y: labelTop, width: 620, height: 200 - labelTop },
          classicReference: { fontId: "arial", fontSize: 20 },
          unsupportedGeometry: roughness,
        }}
      >
        {options.input.label}
      </Text>
      <MetricValue
        options={options}
        envelopeTexts={envelopeTexts}
        roughness={roughness}
      />
      <MetricSamplePill options={options} />
    </>
  );
}
