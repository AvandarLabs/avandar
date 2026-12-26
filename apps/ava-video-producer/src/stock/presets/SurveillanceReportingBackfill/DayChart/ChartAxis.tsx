import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHART } from "../backfillPlaces.constants";
import type { ReactNode } from "react";

/** From the unit down to the upper end of the line under it. */
const UNIT_GAP = 3;

/** The line under all days, and the one that leads up to the unit. */
export function ChartAxis({ top }: Readonly<{ top: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { x, width, floor } = CHART;
  const y = floor + strokeWidth / 2;
  const line = { profile: sketch.shape, stroke: color.line, strokeWidth };
  return (
    <g data-chart-axis="">
      <SteadyShape
        {...line}
        shape={{
          kind: "line",
          x1: x + strokeWidth / 2,
          x2: x + strokeWidth / 2,
          y1: top + UNIT_GAP,
          y2: floor,
        }}
      />
      <g data-day-line="">
        <SteadyShape
          {...line}
          shape={{ kind: "line", x1: x, x2: x + width, y1: y, y2: y }}
        />
      </g>
    </g>
  );
}
