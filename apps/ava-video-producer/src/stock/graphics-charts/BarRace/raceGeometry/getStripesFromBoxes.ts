import { propEq } from "@avandar/utils";
import { SEAM } from "../BarRace.constants";
import { getPaintedRuns, getRunsFromClaims } from "./getRunsFromClaims";
import type { BarBox, BarRun, RaceShape } from "./raceGeometry.types";

/** The length behind a bar's end in which the others take over its share. */
const HANDOVER = 24;

/** Who owns which height in the upright cut at `x`. */
function _getRunsAt({
  boxes,
  x,
}: Readonly<{ boxes: readonly BarBox[]; x: number }>): BarRun[] {
  return getRunsFromClaims(
    boxes.map((box, index) => {
      // A bar keeps its share for one seam past its end, then lets it go.
      const left = box.right + SEAM + HANDOVER - x;
      return {
        index,
        box,
        weight: box.left <= x ? Math.min(1, Math.max(0, left / HANDOVER)) : 0,
      };
    }),
  );
}

/**
 * The ground each bar may paint, as one shape from its origin to its end.
 * Where rows run into each other the shapes lie side by side with bare
 * ground between them, and a bar widens again behind the end of a shorter
 * one. Read by `getRaceDrawing`.
 */
export function getStripesFromBoxes(boxes: readonly BarBox[]): RaceShape[] {
  const cuts = [
    ...new Set(
      boxes.flatMap(({ left, right }) => {
        const start = right + SEAM;
        return [left, right, start, start + HANDOVER / 2, start + HANDOVER];
      }),
    ),
  ]
    .sort((first, second) => {
      return first - second;
    })
    .map((x) => {
      return { x, runs: getPaintedRuns(_getRunsAt({ boxes, x })) };
    });
  return boxes.map(({ left, right }, index) => {
    const edges = cuts.flatMap(({ x, runs }) => {
      const run = runs.find(propEq("index", index));
      return run && x >= left && x <= right ? [{ x, run }] : [];
    });
    return [
      ...edges.map(({ x, run }) => {
        return { x, y: run.top };
      }),
      ...[...edges].reverse().map(({ x, run }) => {
        return { x, y: run.bottom };
      }),
    ];
  });
}

/** The middle of one bar's own stripe, right at that bar's end. */
export function getTipY({
  boxes,
  index,
}: Readonly<{ boxes: readonly BarBox[]; index: number }>): number {
  const { top, right } = boxes[index];
  const own = _getRunsAt({ boxes, x: right }).find(propEq("index", index));
  return own ? (own.top + own.bottom) / 2 : top;
}
