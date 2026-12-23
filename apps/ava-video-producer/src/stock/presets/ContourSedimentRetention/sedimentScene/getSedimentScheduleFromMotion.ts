import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The last frame before a step moves, and the frame it is finished on. */
export type Span = { from: number; to: number };

/** Every step of the clip, each starting where the one before it ends. */
export type SedimentSchedule = {
  /** The steward carries the treatment and sets it into the slope. */
  carry: Span;
  /** The load runs from its place on the slope to its two resting places. */
  run: Span;
  /** The frame the full balance shows. */
  balanceAt: number;
  /** The curve of both moves, which arrives on their last frame. */
  landing: VideoMotion["travel"]["easing"];
};

/** Authored frames at the theme's normal tempo. */
const CUES = { carry: 29, seated: 55, landed: 111, balance: 112 };

/**
 * Frames of every step for one theme's motion. All of them stretch by one
 * factor, so a tempo changes how long the clip takes and never the order of
 * two steps. Even the slowest tempo leaves time to read the balance before
 * the longest loop fade. Every cue falls on a whole frame, so the frame that
 * shows a step finished shows it exactly. Read by `useSedimentScene`.
 */
export function getSedimentScheduleFromMotion(
  motion: Readonly<VideoMotion>,
): SedimentSchedule {
  const at = (cue: number) => {
    return Math.round(CUES.carry + motion.scale(cue - CUES.carry));
  };
  const seated = at(CUES.seated);
  return {
    carry: { from: CUES.carry, to: seated },
    run: { from: seated, to: at(CUES.landed) },
    balanceAt: at(CUES.balance),
    landing: getLandingEasingFromCurve(motion.travel.easing),
  };
}
