import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;

/** What one frame of the clip shows, each strength from 0 to 1. */
export type UncertaintyMoment = {
  /** How far the band has opened from the estimate to both bounds. */
  unfold: number;
  /**
   * Strength of all that waits for the band to stand on both bounds: their
   * values, the interval's name, and the reference with its name and value.
   */
  settledOpacity: number;
  /** How far the reference blade reaches down across the ruler. */
  bladeProgress: number;
  /** Whether the band and the reference stand, so the reading may follow. */
  isInterpreted: boolean;
};

/** Both bounds are reached on this frame, at every tempo. */
const BAND_LANDS_AT = 86;
/** Longest the band takes to open. */
const BAND_FRAMES = 48;
/** The reference blade has come down on this frame, at every tempo. */
const BLADE_LANDS_AT = 111;
/** Longest the blade takes, so that it never starts before the band is open. */
const BLADE_FRAMES = BLADE_LANDS_AT - BAND_LANDS_AT;
/** The interpretation is readable from this frame on. */
const INTERPRETATION_AT = 112;

/**
 * Reads the clip at one frame, for `UncertaintyUnfold`. Both moves land on
 * their own fixed frame. A fast theme shortens them by leaving later, and a
 * slow one never stretches them. Nothing is named before it is in place, and
 * the interpretation appears at once, because it is the line to read.
 */
export function getUncertaintyMomentFromMotion({
  motion,
  frame,
}: Readonly<{ motion: Motion; frame: number }>): UncertaintyMoment {
  const easing = getLandingEasingFromCurve(motion.travel.easing);
  const getMove = ({ to, longest }: { to: number; longest: number }) => {
    const from = to - Math.min(longest, motion.scale(longest));
    return getForwardProgress({ frame, from, to, easing });
  };
  return {
    unfold: getMove({ to: BAND_LANDS_AT, longest: BAND_FRAMES }),
    settledOpacity: motion.reveal(frame, BAND_LANDS_AT),
    bladeProgress: getMove({ to: BLADE_LANDS_AT, longest: BLADE_FRAMES }),
    isInterpreted: frame >= INTERPRETATION_AT,
  };
}
