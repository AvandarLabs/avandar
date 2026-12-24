import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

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
 * before its cue and settled by its end, however slow the theme is.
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
  // Progress is 0 on its first frame, so it sets out a frame before the cue.
  return getSteadyProgress({
    frame,
    from: cue - 1,
    to: Math.min(end, cue - 1 + duration),
    easing: motion.reveal.easing,
  });
}
