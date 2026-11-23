import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import {
  buildMetricCounterText,
  getMetricCounterValueSlot,
} from "../../presets/MetricCounter/getMetricCounterTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Pill } from "../../graphics-common/Pill";
import { ChartText } from "../ChartText";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { PILL_AT } from "./MetricCounter.constants";
import type { MetricFigureData } from "./MetricCounter.types";
import type { ReactNode } from "react";

type Props = MetricFigureData;

/** Renders the metric figure layer for MetricCounter. */
export function MetricFigure(options: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const valueSlot = getMetricCounterValueSlot({
    input: options.input,
    theme,
    value: options.value,
  });
  return (
    <>
      <ChartText
        slot={getChartSlot(options.textSlots, "label")}
        fill={options.color.textMuted}
      >
        {options.input.label}
      </ChartText>
      <ChartText role="figure" slot={valueSlot}>
        {buildMetricCounterText(options.value, options.input.unit)}
      </ChartText>
      <g
        opacity={options.motion.ramp(
          options.frame,
          PILL_AT,
          options.motion.sheet,
        )}
      >
        <Pill
          slotContext={getChartSlot(
            options.textSlots,
            "displayCopy.sampleTotal",
          )}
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
