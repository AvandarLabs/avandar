import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Point } from "../draftLayoutHelpers";
import type { Transfer } from "../getTransfer";

/** The most frames a phrase takes to show. */
const APPEAR_FRAMES = 2;
/** The width of the stage, which routes are given as shares of. */
const STAGE_WIDTH = 960;

/**
 * Where a phrase is and how solid. It is on its way for all of its time under
 * every theme, so that it comes down on the frame its card takes over.
 */
export function usePhrasePose({
  frame,
  way,
  transfer: { cue, land },
}: Readonly<{ frame: number; way: readonly Point[]; transfer: Transfer }>): {
  point: Point;
  opacity: number;
} {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const point = getRoutePointFromProgress({
    points: way.map(({ x, y }) => {
      return { x: x / STAGE_WIDTH, y: y / STAGE_WIDTH };
    }),
    progress: getCueProgress({
      ...{ frame, cue, frames: land - cue, last: land },
      easing: motion.travel.easing,
    }),
  });
  return {
    point: { x: point.x * STAGE_WIDTH, y: point.y * STAGE_WIDTH },
    opacity: getCueProgress({
      ...{ frame, cue, frames: motion.scale(APPEAR_FRAMES) },
      last: cue + APPEAR_FRAMES,
      easing: motion.reveal.easing,
    }),
  };
}
