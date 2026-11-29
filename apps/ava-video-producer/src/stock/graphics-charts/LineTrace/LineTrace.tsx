import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { getLineTraceTextSlots } from "../../presets/LineTrace/getLineTraceTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartText } from "../ChartText";
import { useChartTextSlots } from "../useChartTextSlots";
import { ChartBadge } from "./ChartBadge";
import { ChartDefinitions } from "./ChartDefinitions";
import { ChartGrid } from "./ChartGrid";
import { ChartLegend } from "./ChartLegend";
import { getTraceGeometryFromFrame } from "./getTraceGeometryFromFrame";
import { ReferenceSeries } from "./ReferenceSeries";
import { RevealedTrace } from "./RevealedTrace";
import { TraceHead } from "./TraceHead";
import type { Props } from "./LineTrace.types";
import type { ReactNode } from "react";

/** Renders the authored chart study for StockGraphic at an explicit frame. */
export function LineTrace({
  input,
  frame,
  accent,
  ...rest
}: Readonly<Props>): ReactNode {
  const { atomic, textSlots } = useChartTextSlots(input, getLineTraceTextSlots);
  const { color, stroke, dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const geometry = getTraceGeometryFromFrame({ input, frame, motion });
  const drawing = {
    ...rest,
    input,
    frame,
    accent,
    textSlots,
    atomic,
    color,
    stroke,
    dash,
    sketch,
    shapes,
    geometry,
  };
  return (
    <g>
      <ChartDefinitions {...drawing} />
      <ChartBadge textSlots={textSlots} accent={accent} />
      <ChartGrid {...drawing} />
      <ReferenceSeries {...drawing} />
      <RevealedTrace {...drawing} />
      <TraceHead {...drawing} />
      <ChartLegend {...drawing} />
      <ChartText
        role="note"
        slot={getChartSlot(textSlots, "displayCopy.samplePeriods")}
      />
    </g>
  );
}
