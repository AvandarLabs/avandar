import { Panel } from "../../graphics-common/Panel";
import { getMetricCounterTextSlots } from "../../presets/MetricCounter/getMetricCounterTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useChartTextSlots } from "../useChartTextSlots";
import { getMetricCountFromFrame } from "./getMetricCountFromFrame";
import { MetricBars } from "./MetricBars";
import { MetricCaption } from "./MetricCaption";
import { MetricFigure } from "./MetricFigure";
import { MetricHeading } from "./MetricHeading";
import type { Props } from "./MetricCounter.types";
import type { ReactNode } from "react";

/** Renders MetricCounter within the authored stock graphics. */
export function MetricCounter({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic, textSlots } = useChartTextSlots(
    input,
    getMetricCounterTextSlots,
  );
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { bars, value } = getMetricCountFromFrame({
    input,
    frame,
    motion,
  });
  return (
    <g>
      <MetricHeading {...{ accent, textSlots }} />
      <Panel x={126} y={135} width={708} height={356}>
        <MetricFigure
          {...{ input, frame, accent, color, motion, value, textSlots }}
        />
        <MetricBars
          {...{
            input,
            frame,
            accent,
            atomic,
            corner,
            shapes,
            motion,
            bars,
          }}
        />
      </Panel>
      <MetricCaption textSlots={textSlots} />
    </g>
  );
}
