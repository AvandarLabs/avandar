import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWayPosition } from "./getWayPosition";
import type { Turn } from "../extractionCueHelpers";
import type { RowLayout } from "../layout/layout.types";

/** Frames a value stands beside its line before it sets out. */
const STAND_FRAMES = 2;
/** Frames it takes to its cell, before the theme's tempo. */
const WAY_FRAMES = 19;
/** Between the end of its line and the value that sets out from there. */
const START_GAP = 6;

/**
 * Where the box of a value on its way is, by its left edge and its middle. It
 * sets out from the end of its line and lands exactly on the last frame of
 * its section's turn, where the cell takes over.
 */
export function useWayPosition({
  frame,
  turn: { from, last },
  row: { lines, cells, middle },
  fieldIndex,
}: Readonly<{
  frame: number;
  turn: Turn;
  row: RowLayout;
  fieldIndex: number;
}>): { x: number; y: number } {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { value } = lines[fieldIndex];
  return getWayPosition({
    start: {
      x: value.x + value.width + START_GAP,
      y: (value.top + value.bottom) / 2,
    },
    end: { x: cells[fieldIndex].x, y: middle },
    progress: getSteadyProgress({
      frame,
      from: Math.max(from + STAND_FRAMES, last - scale(WAY_FRAMES)),
      to: last,
      easing: getLandingEasingFromCurve(travel.easing),
    }),
  });
}
