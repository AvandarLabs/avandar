import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FILL_CUES } from "../revenueCues.constants";

/** Frames a bar takes to fill, at normal tempo. */
const FILL_FRAMES = 32;

/** How far the bar of a period is filled, and when it is full. */
export function usePeriodFill({
  frame,
  index,
}: Readonly<{ frame: number; index: number }>): {
  reveal: number;
  filled: number;
} {
  const { travel, scale } = GraphicThemeHooks.useGraphicMotion();
  const { fill, full } = FILL_CUES[index];
  const filled = Math.min(fill + scale(FILL_FRAMES), full);
  const { easing } = travel;
  return {
    reveal: getSteadyProgress({ frame, from: fill, to: filled, easing }),
    filled,
  };
}
