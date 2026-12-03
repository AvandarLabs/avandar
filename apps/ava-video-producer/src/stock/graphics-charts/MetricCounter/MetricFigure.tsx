import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Pill } from "../../graphics-common/Pill";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getMetricCounterValueSlot } from "../../presets/MetricCounter/getMetricCounterTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FIGURE_SIZE, PILL_AT } from "./MetricCounter.constants";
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
  const unit = options.input.unit;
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
      <g
        opacity={options.motion.ramp(
          options.frame,
          PILL_AT,
          options.motion.sheet,
        )}
      >
        <Pill
          fit={{
            slotId: "displayCopy.sampleTotal",
            fieldPath: ["displayCopy", "sampleTotal"],
          }}
          x={170}
          y={326}
          width={173}
          text={getStockDisplayCopyFromDescriptor({
            descriptor: LEGACY_DISPLAY_COPY["metric-counter"].sampleTotal,
          })}
          color={options.accent}
        />
      </g>
    </>
  );
}
