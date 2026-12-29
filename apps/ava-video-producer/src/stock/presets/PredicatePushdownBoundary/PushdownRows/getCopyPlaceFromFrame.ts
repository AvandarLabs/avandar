import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { PUSHDOWN_FLIGHT } from "../pushdownCues.constants";
import {
  PUSHDOWN_BORDER,
  PUSHDOWN_SOURCE,
  PUSHDOWN_TRAY,
} from "../pushdownPlaces.constants";

type Place = { left: number; top: number };

type GetCopyPlaceOptions = {
  frame: number;
  landing: number;
  width: number;
  fromTop: number;
  toTop: number;
  easing: (progress: number) => number;
};

/** How far over the border a copy is before it leaves its row's height. */
const CLEAR = 6;

/**
 * The place of a copy on a frame, or undefined before it sets out. It comes
 * out from under its row, crosses the border on the row's own height, and only
 * then turns to its place. It is there on the frame of its landing.
 */
export function getCopyPlaceFromFrame({
  frame,
  landing,
  width,
  fromTop,
  toTop,
  easing,
}: Readonly<GetCopyPlaceOptions>): Place | undefined {
  const cue = landing - PUSHDOWN_FLIGHT;
  if (frame < cue) {
    return undefined;
  }
  const start = PUSHDOWN_SOURCE.left + PUSHDOWN_SOURCE.width - width;
  const turn = PUSHDOWN_BORDER.x + CLEAR;
  const end = PUSHDOWN_TRAY.left + PUSHDOWN_TRAY.inset;
  const level = turn - start;
  const rest = Math.hypot(end - turn, toTop - fromTop);
  const way =
    (level + rest) *
    getCueProgress({
      ...{ frame, cue, last: landing, easing },
      frames: PUSHDOWN_FLIGHT,
    });
  const share = Math.max(0, way - level) / rest;
  return {
    left: way < level ? start + way : turn + (end - turn) * share,
    top: fromTop + (toTop - fromTop) * share,
  };
}
