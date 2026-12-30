import {
  BACKFILL_CUES,
  FLIGHTS,
  MOST_FLIGHTS,
  SHORT_STEPS,
  type ArrivalPace,
} from "../backfillCues.constants";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

type Options = {
  /** How many reports arrive late. */
  numLate: number;
  motion: Pick<VideoMotion, "scale" | "scaleStagger">;
};

/** Whether late reports are few enough to be followed one by one. */
export function isFewReports(numLate: number): boolean {
  return numLate <= MOST_FLIGHTS;
}

/** The lengths that apply to this many late reports. */
export function getPaceFromCount(numLate: number): ArrivalPace {
  return isFewReports(numLate) ? FLIGHTS : SHORT_STEPS;
}

/** How long one report travels at most, at the theme's tempo. */
export function getTravelFrames({
  numLate,
  motion,
}: Readonly<Options>): number {
  const { travel, longestTravel } = getPaceFromCount(numLate);
  return Math.min(motion.scale(travel), longestTravel);
}

/**
 * The frame on which each late report lies in its column, in their order. A
 * theme's tempo and stagger set the pace, as far as all of them have landed
 * before the revised total. They are whole frames, so that a landing is
 * always seen, and no two reports share one.
 */
export function getLandingFramesFromMotion({
  numLate,
  motion,
}: Readonly<Options>): number[] {
  const { step, leastStep } = getPaceFromCount(numLate);
  const first =
    BACKFILL_CUES.firstPickUp + getTravelFrames({ numLate, motion });
  const mostStep =
    (BACKFILL_CUES.lastLanding - first) / Math.max(1, numLate - 1);
  // A theme without tempo and stagger scales a step to no number at all.
  const themeStep = motion.scaleStagger(step) || 0;
  const usedStep = Math.min(mostStep, Math.max(leastStep, themeStep));
  return Array.from({ length: numLate }, (_, arrival) => {
    return Math.round(first + arrival * usedStep);
  });
}
