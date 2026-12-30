import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { GROW_FRAMES } from "../registrationCues.constants";

/** The size a mark comes in at, in which its number already has room. */
const FIRST_SIZE = 0.8;

/**
 * How large the mark of a landmark is that has just been found, as a share of
 * its size. It is there at once, so its number can be read from the cue on.
 */
export function useGrowth({
  frame,
  contact,
}: Readonly<{ frame: number; contact: number }>): number {
  const { duration, easing } = GraphicThemeHooks.useGraphicMotion().entrance;
  const progress = getCueProgress({
    frame,
    cue: contact,
    frames: duration,
    last: contact + GROW_FRAMES,
    easing,
  });
  return FIRST_SIZE + (1 - FIRST_SIZE) * progress;
}
