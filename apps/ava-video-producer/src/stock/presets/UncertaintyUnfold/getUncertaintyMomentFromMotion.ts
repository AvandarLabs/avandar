import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

/** What one frame of the clip shows, each from 0 to 1. */
export type UncertaintyMoment = {
  /** How far the band has opened from the estimate to both bounds. */
  unfold: number;
  /** Strength of the bounds' values and of the interval's name. */
  boundOpacity: number;
  /** How far the reference blade reaches down across the ruler. */
  bladeProgress: number;
  referenceOpacity: number;
  interpretationOpacity: number;
};

/** The band opens after this frame. */
const BAND_FROM = 38;
/** Both bounds are reached by now, and the reference comes next. */
const BAND_TO = 86;
/** The reference has settled, and the interpretation comes next. */
const REFERENCE_TO = 111;
const FADE_FRAMES = 10;

/**
 * Reads the clip at one frame, for `UncertaintyUnfold`. Each part starts on
 * its own fixed frame. A fast theme shortens the moves, and a slow one never
 * stretches a move into the next part.
 */
export function getUncertaintyMomentFromMotion({
  motion,
  frame,
}: Readonly<{ motion: Motion; frame: number }>): UncertaintyMoment {
  const travel = getLandingEasingFromCurve(motion.travel.easing);
  const getMove = ({ from, to }: { from: number; to: number }) => {
    const duration = Math.min(to - from, motion.scale(to - from));
    return getForwardProgress({
      frame,
      from,
      to: from + duration,
      easing: travel,
    });
  };
  // A straight fade is visible from its very first frame in every theme.
  const getFade = (from: number) => {
    const duration = Math.min(FADE_FRAMES, motion.scale(FADE_FRAMES));
    return Math.min(1, Math.max(0, (frame - from) / duration));
  };
  return {
    unfold: getMove({ from: BAND_FROM, to: BAND_TO }),
    boundOpacity: getFade(BAND_TO - FADE_FRAMES),
    bladeProgress: getMove({ from: BAND_TO, to: REFERENCE_TO }),
    referenceOpacity: getFade(BAND_TO),
    interpretationOpacity: getFade(REFERENCE_TO),
  };
}
