import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TABLE_TOP } from "../CachedRelation/useCachedRelationPresentation";
import { COLUMN_WIDTH } from "../getCacheSceneFromFrame";
import { RouteLine } from "./RouteLine/RouteLine";
import type { ReactNode } from "react";

type Props = {
  /** Unique to this route on its canvas. */
  id: string;
  /** Where the route leaves its request. */
  startX: number;
  /** Which table column the route leads to, counted from the left. */
  columnIndex: number;
  /** How much of the route is drawn, from 0 to 1. */
  progress: number;
  color: string;
};

/** Where a port stands as long as the lines are thin enough. */
const PORT_Y = 252;

/** Heavier lines lift a port, so it still ends above the table's outline. */
function _getPortY({
  radius,
  strokeWidth,
  tableStrokeWidth,
}: Readonly<{
  radius: number;
  strokeWidth: number;
  tableStrokeWidth: number;
}>): number {
  const lowest = TABLE_TOP - tableStrokeWidth / 2 - radius - strokeWidth / 2;
  return Math.min(PORT_Y, lowest);
}

/** A line from a request to one column, with a port where it arrives. */
export function ColumnRoute({
  id,
  startX,
  columnIndex,
  progress,
  color,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const x = 144 + columnIndex * COLUMN_WIDTH;
  const strokeWidth = scales.stroke(style.routeStrokeWidth);
  const tableStrokeWidth = scales.stroke(style.tableStrokeWidth);
  const { portRadius: radius } = style;
  const portY = _getPortY({ radius, strokeWidth, tableStrokeWidth });
  return (
    <>
      <RouteLine
        {...{ id, startX, progress, color, strokeWidth }}
        endX={x}
        endY={portY - radius}
      />
      {progress === 1 ? (
        <SteadyShape
          shape={{ kind: "circle", cx: x, cy: portY, r: radius }}
          profile={sketch.shape}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
        />
      ) : undefined}
    </>
  );
}
