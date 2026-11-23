import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import { getLineTraceTextSlots } from "../../presets/LineTrace/getLineTraceTextSlots";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { ChartText } from "../ChartText";
import { useChartTextSlots } from "../useChartTextSlots";
import { Pill } from "../../graphics-common/Pill";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
export function LineTrace(props: Readonly<Props>): ReactNode {
  const { atomic, textSlots } = useChartTextSlots(
    props.input,
    getLineTraceTextSlots,
  );
  const { color, stroke, dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const geometry = getTraceGeometryFromFrame({
    input: props.input,
    frame: props.frame,
    motion,
  });
  const drawing = {
    ...props,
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
      <_ChartBadge textSlots={textSlots} accent={props.accent} />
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

function _ChartBadge({
  textSlots,
  accent,
}: Readonly<{
  textSlots: readonly SingleLineTextSlot[];
  accent: Props["accent"];
}>): ReactNode {
  return (
    <Pill
      slotContext={getChartSlot(textSlots, "displayCopy.fictionalData")}
      x={748}
      y={44}
      width={148}
      text={getChartSlot(textSlots, "displayCopy.fictionalData").text}
      color={accent}
    />
  );
}
