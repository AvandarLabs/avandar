import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ChartBadge } from "./ChartBadge";
import { ChartDefinitions } from "./ChartDefinitions";
import { ChartGrid } from "./ChartGrid";
import { ChartLegend } from "./ChartLegend";
import { getTraceGeometryFromFrame } from "./getTraceGeometryFromFrame";
import { SAMPLE_NOTE_SIZE } from "./LineTrace.constants";
import { ReferenceSeries } from "./ReferenceSeries";
import { RevealedTrace } from "./RevealedTrace";
import { TraceHead } from "./TraceHead";
import type { Drawing, Props } from "./LineTrace.types";
import type { ReactNode } from "react";

const SAMPLE_PERIODS_FIT = {
  slotId: "displayCopy.samplePeriods",
  fieldPath: ["displayCopy", "samplePeriods"],
} as const;

function useTraceDrawing({
  input,
  frame,
  ...graphic
}: Readonly<Props>): Drawing {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, stroke, dash, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const geometry = getTraceGeometryFromFrame({
    input,
    frame,
    motion,
  });
  return {
    ...graphic,
    input,
    frame,
    atomic,
    color,
    stroke,
    dash,
    sketch,
    shapes,
    geometry,
  };
}

/** Renders the authored chart study for StockGraphic at an explicit frame. */
export function LineTrace({ accent, ...graphic }: Readonly<Props>): ReactNode {
  const drawing = useTraceDrawing({ ...graphic, accent });
  return (
    <g>
      <ChartDefinitions {...drawing} />
      <ChartBadge accent={accent} />
      <ChartGrid {...drawing} />
      <ReferenceSeries {...drawing} />
      <RevealedTrace {...drawing} />
      <TraceHead {...drawing} />
      <ChartLegend {...drawing} />
      <Text
        role="note"
        x={896}
        y={548}
        size={SAMPLE_NOTE_SIZE}
        anchor="end"
        fit={SAMPLE_PERIODS_FIT}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["line-trace"].samplePeriods,
        })}
      </Text>
    </g>
  );
}
