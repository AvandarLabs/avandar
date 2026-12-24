import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** What shows on the cue itself, so that its frame is never empty. */
const FIRST_OPACITY = 0.4;

type Options = Readonly<{
  frame: number;
  /** First frame the part is seen on. */
  cue: number;
  /** Frame it has settled by under every theme. */
  end: number;
  /** Which of the theme's lengths it takes. */
  length: "hero" | "reveal";
}>;

/**
 * Opacity of a part of `CapabilityMatrix` that appears in place. It is bare
 * before its cue, plainly seen on it and settled by its end, whatever the
 * theme's length and curve.
 */
export function useCapabilityFade({
  frame,
  cue,
  end,
  length,
}: Options): number {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const duration = length === "hero" ? motion.hero : motion.reveal.duration;
  if (frame < cue) {
    return 0;
  }
  const progress = getSteadyProgress({
    frame,
    from: cue,
    to: Math.min(end, cue + duration),
    easing: motion.reveal.easing,
  });
  return FIRST_OPACITY + (1 - FIRST_OPACITY) * progress;
}
