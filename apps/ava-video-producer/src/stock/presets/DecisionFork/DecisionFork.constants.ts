import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";

/**
 * The fork's shared layout and cue frames, in one module so a cue one
 * component lands on is the cue every other component reads: the gate, the
 * rail it cuts and the condition it accents all start and finish together
 * because they name these values instead of restating them.
 */

/** Left edge of the branch columns, in canvas units. */
export const CANVAS_LEFT = 40;
/** Width the branch columns share between them, in canvas units. */
export const CONTENT_WIDTH = 880;
/** Top of the trunk the scenario drops down, in canvas units. */
export const TRUNK_TOP_Y = 174;
/** Baseline of the selection label under the outcomes. */
export const SELECTION_LABEL_Y = 557;

/** First frame of the marker's appearance at the top of the trunk. */
export const MARKER_APPEAR_FROM = 12;
/** First frame the trunk draws in. */
export const TRUNK_FROM = 16;
/** First frame each branch rail draws in. */
export const RAIL_DRAW_FROM = 18;
/** First frame the marker drops toward the junction. */
export const MARKER_DROP_FROM = 18;
/** Cue the condition and outcome cards arrive on. */
export const ARRIVE_CUE = 20;
/** Frame the setup has fully drawn by. */
export const SETUP_TO = 31;
/** Frame the marker reaches the junction and starts its rest. */
export const MARKER_DROP_TO = 32;
/** First frame the unused gates start closing. */
export const GATE_FROM = 63;
/** Frame every unused gate is closed and its rail cut. */
export const GATE_TO = 72;
/** Frame the marker leaves the junction: the frame the gates land. */
export const TRAVEL_FROM = GATE_TO;
/** Frame the marker reaches its rest beside the chosen condition. */
export const FIRST_TRAVEL_TO = 87;
/** Last frame of that rest; the second leg starts after it. */
export const SECOND_TRAVEL_FROM = 93;
/** Frame the marker contacts the port above the chosen outcome. */
export const CONTACT_FRAME = 112;
/** First disclosed frame: outcome accent and selection label. */
export const DISCLOSURE_FRAME = CONTACT_FRAME + 1;
/** Frame disclosure has settled and the identical hold begins. */
export const HOLD_FROM = 119;

type GetCueFadeProgressOptions = {
  frame: number;
  from: number;
  duration: number;
  finishBy: number;
  easing: (progress: number) => number;
};

/**
 * One reveal's progress on a cue: the fade length is the theme's, never a
 * literal, bounded to its window so the cue still lands on the frame the
 * choreography promises at any tempo or token value.
 */
export function getCueFadeProgress({
  frame,
  from,
  duration,
  finishBy,
  easing,
}: Readonly<GetCueFadeProgressOptions>): number {
  return getForwardProgress({
    frame,
    from,
    to: from + Math.min(duration, finishBy - from),
    easing,
  });
}
