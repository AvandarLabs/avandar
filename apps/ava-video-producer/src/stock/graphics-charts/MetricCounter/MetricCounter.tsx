import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import { getMetricCounterTextSlots } from "../../presets/MetricCounter/getMetricCounterTextSlots";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { ChartText } from "../ChartText";
import { useChartTextSlots } from "../useChartTextSlots";
import { Panel } from "../../graphics-common/Panel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMetricCountFromFrame } from "./getMetricCountFromFrame";
import { MetricBars } from "./MetricBars";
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
      <_MetricCaption textSlots={textSlots} />
    </g>
  );
}

function _MetricCaption({
  textSlots,
}: Readonly<{ textSlots: readonly SingleLineTextSlot[] }>): ReactNode {
  return (
    <ChartText
      role="secondary"
      slot={getChartSlot(
        textSlots,
        "displayCopy.aMeasuredArrivalFollowedByAReadingHold",
      )}
    />
  );
}
