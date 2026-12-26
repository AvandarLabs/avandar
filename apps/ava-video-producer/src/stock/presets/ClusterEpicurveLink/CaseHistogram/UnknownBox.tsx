import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHART } from "../clusterPlaces.constants";
import type { ClusterChart } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

/** The box is at least this many blocks high, also when it is empty. */
const LEAST_UNITS = 3;
/** From the highest block to the top of the box. */
const TOP_ROOM = 6;
/** From the baseline to the bottom of the box. */
const BOTTOM_ROOM = 4;

/**
 * The box around all cases without a known day. Its dashes and the gap before
 * it say that it is not one more day.
 */
export function UnknownBox({
  chart: { columns, unitPitch },
}: Readonly<{ chart: ClusterChart }>): ReactNode {
  const { color, corner, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const { x, width: columnWidth } = columns[columns.length - 1];
  const tallest = Math.min(
    ...columns.map(({ top }) => {
      return top;
    }),
  );
  const { baseline } = CHART;
  const y = Math.min(tallest, baseline - LEAST_UNITS * unitPitch) - TOP_ROOM;
  const width = columnWidth - strokeWidth;
  return (
    <g data-unknown-box>
      <SteadyRect
        {...{ y, width, strokeWidth }}
        x={x - width / 2}
        height={baseline + BOTTOM_ROOM - y}
        rx={Math.min(scales.corner(corner.chip), TOP_ROOM)}
        fill="none"
        stroke={color.line}
        strokeDasharray={dash.pending.join(" ")}
      />
    </g>
  );
}
