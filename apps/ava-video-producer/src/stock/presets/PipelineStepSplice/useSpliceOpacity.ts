import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SpliceSpan } from "./getSpliceScheduleFromMotion";

/**
 * How visible something is that answers a cue: not at all before it, faint on
 * the cue itself and whole on the span's last frame. Read by every part of the
 * splice that comes in, so none of them shows early or misses its cue.
 */
export function useSpliceOpacity(frame: number): (span: SpliceSpan) => number {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { easing } = GraphicThemeHooks.useGraphicMotion().reveal;
  const faintest = tokens.alpha.ghost;
  return ({ from, to }) => {
    if (frame < from) {
      return 0;
    }
    const progress = getSteadyProgress({ frame, from, to, easing });
    return faintest + (1 - faintest) * progress;
  };
}
