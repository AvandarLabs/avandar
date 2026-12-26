import { Fragment } from "react";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DESK } from "../classroomRoom.constants";
import {
  getPointOnRoute,
  getRouteLength,
  makeRouteFromCorners,
} from "../classroomRoutes/classroomRouteHelpers";
import type { ReactNode } from "react";

type Props = {
  /** How far the desks have cleared the floor, from 0 to 1. */
  progress: number;
  accent: string;
};

/** The crowded row, right across the lane that the learners need. */
const ROW_Y = 262;
/** How the desks turn from the row to the wall. */
const RADIUS = 24;
/** How far an outer desk gets ahead of the inner one that follows it. */
const LEAD = 1.5;
/** The desks part like a curtain, two to each wall. */
const DESKS = [
  { from: 174, wallX: 52, y: 425, isOuter: true },
  { from: 282, wallX: 52, y: 335, isOuter: false },
  { from: 390, wallX: 625, y: 335, isOuter: false },
  { from: 498, wallX: 625, y: 425, isOuter: true },
].map(({ from, wallX, y, isOuter }) => {
  const route = makeRouteFromCorners({
    start: { x: from, y: ROW_Y },
    corners: [{ x: wallX, y: ROW_Y, radius: RADIUS }],
    end: { x: wallX, y },
  });
  return { id: `${from}`, route, isOuter };
});

/**
 * How far along its way a desk is. The outer desks go ahead and turn before
 * the inner ones come up behind them, whatever the pace of the change is.
 */
function _getDeskProgress({
  progress,
  isOuter,
}: Readonly<{ progress: number; isOuter: boolean }>): number {
  return isOuter ? 1 - (1 - progress) ** LEAD : progress ** LEAD;
}

/**
 * The desks. They can be seen well while they stand in the way, and step back
 * behind the open lane as they part.
 */
export function ClassroomDesks({
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("default");
  const crowdedColor = useQuietLineColor({ accent, on: "ground" });
  return (
    <g data-desks={progress}>
      {DESKS.map(({ id, route, isOuter }, index) => {
        const distance =
          _getDeskProgress({ progress, isOuter }) * getRouteLength(route);
        const { x, y } = getPointOnRoute({ route, distance });
        const top = { x, y, ...DESK, strokeWidth, rx: scales.corner(5) };
        return (
          <Fragment key={id}>
            <SteadyRect
              data-desk={index}
              {...top}
              fill={color.surface}
              stroke={color.line}
            />
            {progress < 1 ? (
              <SteadyRect
                {...top}
                fill="none"
                stroke={crowdedColor}
                opacity={1 - progress}
              />
            ) : null}
          </Fragment>
        );
      })}
    </g>
  );
}
