import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DuplicateSpan } from "./getDuplicateScheduleFromMotion";

/**
 * How visible something is that answers a cue: not at all before it, faint on
 * the cue itself and whole on the span's last frame. Read by every part of the
 * review, so nothing shows early or misses its cue.
 */
export function useDuplicateOpacity(
  frame: number,
): (span: DuplicateSpan) => number {
  const { ghost } = GraphicThemeHooks.useGraphicTokens().alpha;
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  return ({ from, to }) => {
    const progress = getSteadyProgress({ frame, from, to, easing });
    return frame < from ? 0 : ghost + (1 - ghost) * progress;
  };
}
