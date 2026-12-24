import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { getSteadySketchProfile } from "../../primitives/SteadyShape/getSteadySketchProfile";
import type { ResolvedSketchProfile } from "../../../videoTheme/videoTheme.types";

type Options = Readonly<{
  /** The box as `SteadyRect` is given it. */
  box: Readonly<{ x: number; y: number; width: number; height: number }>;
  profile: ResolvedSketchProfile;
  strokeWidth: number;
  /** Where along the box the edge is read. */
  x: number;
  side: "top" | "bottom";
}>;
type Point = Readonly<{ x: number; y: number }>;

/** Straight pieces per curve. */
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

/** Heights at which one hand-drawn curve passes `x`. */
function _getCrossings({
  controls,
  x,
}: Readonly<{ controls: readonly Point[]; x: number }>): number[] {
  const points = Array.from({ length: CURVE_PIECES + 1 }, (_, piece) => {
    return _getCurvePoint({ controls, t: piece / CURVE_PIECES });
  });
  return points.slice(1).flatMap((end, index) => {
    const start = points[index];
    const share = (x - start.x) / (end.x - start.x);
    return share >= 0 && share <= 1
      ? [start.y + share * (end.y - start.y)]
      : [];
  });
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
 * The outer painted edge over or under a box that `SteadyRect` draws, at one
 * place along it. A hand-drawn line wanders up to 1.5 units around its box and
 * lies elsewhere at every `x`, so what lands on it has to follow the line.
 */
export function getDrawnEdgeFromBox({
  box,
  profile,
  strokeWidth,
  x,
  side,
}: Options): number {
  const nominal = side === "top" ? box.y : box.y + box.height;
  const shape = { kind: "rect", ...box } as const;
  const paint = { stroke: "currentColor", strokeWidth, fill: "none" };
  const middle = box.y + box.height / 2;
  const crossings = getSketchPathsFromShape({
    shape,
    paint,
    profile: getSteadySketchProfile({ shape, profile, paint }),
  })
    .filter(({ stroke }) => {
      return stroke !== "none";
    })
    .flatMap(({ d }) => {
      return _getCurvesFromPath(d);
    })
    .flatMap((controls) => {
      return _getCrossings({ controls, x });
    })
    .filter((y) => {
      return side === "top" ? y < middle : y > middle;
    });
  const edges = crossings.length > 0 ? crossings : [nominal];
  return side === "top"
    ? Math.min(...edges) - strokeWidth / 2
    : Math.max(...edges) + strokeWidth / 2;
}
