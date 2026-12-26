import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHART } from "../clusterPlaces.constants";
import type { ChartColumn } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

/**
 * One line under all days. It ends before the unknown cases, which have no
 * place in time.
 */
export function DayAxis({
  columns,
}: Readonly<{ columns: readonly ChartColumn[] }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const width = useCappedStroke("hairline");
  const y = CHART.baseline + width / 2;
  const days = columns.slice(0, -1);
  const last = days[days.length - 1];
  return (
    <g data-day-axis>
      <SteadyShape
        shape={{
          kind: "line",
          x1: CHART.x,
          y1: y,
          x2: last.x + last.width / 2,
          y2: y,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={width}
      />
    </g>
  );
}
