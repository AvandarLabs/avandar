import { propNotEq } from "@avandar/utils";
import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { getSteadySketchProfile } from "../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import type { ResolvedSketchProfile } from "../../../videoTheme/videoTheme.types";

/** A box of the bus, with the hand-drawn line around it. */
export type DrawnBox = {
  box: Readonly<{ x: number; y: number; width: number; height: number }>;
  profile: ResolvedSketchProfile;
  strokeWidth: number;
};
type Point = { x: number; y: number };

/** Straight pieces per curve, too many to tell from the curve itself. */
const CURVE_PIECES = 32;

function _getCurvePoint({
  controls: [start, first, second, end],
  t,
}: Readonly<{ controls: readonly Point[]; t: number }>): Point {
  const rest = 1 - t;
  const mix = (axis: "x" | "y") => {
    return (
      rest ** 3 * start[axis] +
      3 * rest ** 2 * t * first[axis] +
      3 * rest * t ** 2 * second[axis] +
      t ** 3 * end[axis]
    );
  };
  return { x: mix("x"), y: mix("y") };
}

/** The curves of a sketched outline, each as its start and three controls. */
function _getCurvesFromPath(pathData: string): Point[][] {
  return pathData
    .split("M")
    .slice(1)
    .map((curve) => {
      const numbers = curve
        .split(/[\sC,]+/u)
        .filter(Boolean)
        .map(Number);
      return [0, 2, 4, 6].map((at) => {
        return { x: numbers[at], y: numbers[at + 1] };
      });
    });
}

/**
 * The theme's hand-drawn outline of a box as runs of short straight pieces. It
 * strays no further than `SteadyRect` allows.
 *
 * Chromium strokes a curve that bends less than about 0.2% of its length as
 * one straight line, up to half a unit from where the curve runs along the bus.
 * It paints straight pieces exactly where they are, so an event can meet them.
 */
export function getDrawnOutlineFromBox({
  box,
  profile,
  strokeWidth,
}: Readonly<DrawnBox>): Point[][] {
  const shape = { kind: "rect", ...box } as const;
  const paint = { stroke: "currentColor", strokeWidth, fill: "none" };
  return getSketchPathsFromShape({
    shape,
    paint,
    profile: getSteadySketchProfile({ shape, profile, paint }),
  })
    .filter(propNotEq("stroke", "none"))
    .flatMap(({ d }) => {
      return _getCurvesFromPath(d);
    })
    .map((controls) => {
      return Array.from({ length: CURVE_PIECES + 1 }, (_, piece) => {
        return _getCurvePoint({ controls, t: piece / CURVE_PIECES });
      });
    });
}
