import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CHART } from "../clusterPlaces.constants";
import type { ClusterChart } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

type Props = {
  chart: ClusterChart;
  /** The place of the day in the list. */
  index: number;
};

/** From the blocks of the column to the middle of the outline. */
const ROOM = 4;
/** A rounder outline would come too near to the corners of the blocks. */
const ROUNDEST = 6;

/** The outline around all cases of the chosen day, or its empty place. */
export function ChosenColumn({
  chart: { columns, units, unitPitch },
  index,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const { x, top } = columns[index];
  const width = units[0].width + 2 * ROOM;
  const y = Math.min(top, CHART.baseline - unitPitch) - ROOM + 1;
  return (
    <g data-focused-column>
      <SteadyRect
        {...{ y, width, strokeWidth }}
        x={x - width / 2}
        height={CHART.baseline + 1 - y}
        rx={Math.min(scales.corner(corner.chip), ROUNDEST)}
        fill="none"
        stroke={color.highlight}
      />
    </g>
  );
}
