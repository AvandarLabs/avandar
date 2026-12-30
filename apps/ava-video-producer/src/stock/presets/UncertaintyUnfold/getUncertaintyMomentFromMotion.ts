import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Motion = ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
type Easing = Motion["travel"]["easing"];

/** First and last frame of a move, or of the room a fade has. */
type Span = { from: number; to: number };

/** What one frame of the clip shows, each strength from 0 to 1. */
export type UncertaintyMoment = {
  /** Strength of the whole picture as it opens. */
  openingOpacity: number;
  /** How far the band has opened from the estimate to both bounds. */
  unfold: number;
  /** Strength of both bounds' values and of the band's own name. */
  boundOpacity: number;
  /** How far the reference blade reaches down across the ruler. */
  bladeProgress: number;
  /** Strength of the reference: its blade, name and value. */
  referenceOpacity: number;
  /** Whether the band and the reference stand, so the reading may follow. */
  isInterpreted: boolean;
};

/** The ruler and the estimate start to appear on this frame. */
const OPENS_AT = 12;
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

/** The curve that runs from the end of another back to its start. */
function _getReversedEasing(easing: Easing): Easing {
  return (progress) => {
    return 1 - easing(1 - progress);
  };
}

/**
 * A theme's curve, trimmed so that the move is under way from its first moment
 * and arrives in its last, even if the curve dips first or arrives early.
 */
function _getMoveEasing(easing: Easing): Easing {
  const landing = getLandingEasingFromCurve(easing);
  // Leaving is landing, seen backward.
  return _getReversedEasing(
    getLandingEasingFromCurve(_getReversedEasing(landing)),
  );
}

/**
 * Reads the clip at one frame, for `UncertaintyUnfold`. Both moves land on
 * their own fixed frame. A fast theme shortens them by leaving later, and a
 * slow one never stretches them.
 *
 * Everything fades in at the theme's own pace, but is all there before the next
 * part needs it: the opening when the band leaves, the bounds and the reference
 * when the blade lands. The interpretation appears at once, because it is the
 * line to read.
 */
export function getUncertaintyMomentFromMotion({
  motion,
  frame,
}: Readonly<{ motion: Motion; frame: number }>): UncertaintyMoment {
  const moveEasing = _getMoveEasing(motion.travel.easing);
  const getMoveSpan = ({
    to,
    longest,
  }: {
    to: number;
    longest: number;
  }): Span => {
    return { from: to - Math.min(longest, motion.scale(longest)), to };
  };
  const getFade = ({ from, to }: Span) => {
    return getForwardProgress({
      frame,
      from,
      to: Math.min(to, from + motion.reveal.duration),
      easing: motion.reveal.easing,
    });
  };
  const band = getMoveSpan({ to: BAND_LANDS_AT, longest: BAND_FRAMES });
  const blade = getMoveSpan({ to: BLADE_LANDS_AT, longest: BLADE_FRAMES });
  return {
    openingOpacity: getFade({ from: OPENS_AT, to: band.from }),
    unfold: getForwardProgress({ frame, ...band, easing: moveEasing }),
    boundOpacity: getFade({ from: band.to, to: blade.to }),
    bladeProgress: getForwardProgress({ frame, ...blade, easing: moveEasing }),
    referenceOpacity: getFade(blade),
    isInterpreted: frame >= INTERPRETATION_AT,
  };
}
