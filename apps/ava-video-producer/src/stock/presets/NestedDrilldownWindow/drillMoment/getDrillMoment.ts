import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getLandingEasingFromCurve } from "../../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { DRILL_CUES } from "./drillCues.constants";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { StepCues } from "./drillCues.constants";

/** How far each part of one narrowing is, from 0 to 1. */
export type DrillStep = {
  /** The window around the chosen part. */
  marked: number;
  /** The leaving of everything else. */
  gone: number;
  /** The way of the cards that stay, first to the side. */
  across: number;
  /** And then up or down. */
  down: number;
  /** The change of the heads, once every card stands in its place. */
  heads: number;
  /** Whether the choice stands in the path. */
  isCommitted: boolean;
};

/** Everything that changes from frame to frame, read by every part. */
export type DrillMoment = {
  overview: number;
  group: DrillStep;
  subgroup: DrillStep;
};

/** How the time from leaving to commit is shared out, in this order. */
const SHARES = { gone: 0.25, across: 0.3, down: 0.23, heads: 0.22 } as const;
/** The most frames a window takes to stand out in full. */
const MARK_FRAMES = 8;
/** Frames the overview takes to fade in. */
const OVERVIEW_FRAMES = 20;
/** The heads are done this much before the frame they have to be read on. */
const HEADS_LEAD = 0.25;

const STEP_AHEAD: DrillStep = {
  marked: 0,
  gone: 0,
  across: 0,
  down: 0,
  heads: 0,
  isCommitted: false,
};

type Clock = { frame: number; motion: VideoMotion };

/**
 * One narrowing. Its parts follow each other: a slow theme gets no more than
 * the share of each part, so the order holds in every tempo.
 */
function _getStep({
  frame,
  motion,
  cues: { mark, leave, commit },
}: Readonly<Clock & { cues: StepCues }>): DrillStep {
  const time = commit - HEADS_LEAD - leave;
  const getFrames = (share: number): number => {
    return Math.min(time * share, motion.scale(time * share));
  };
  const across = leave + getFrames(SHARES.gone);
  const down = across + getFrames(SHARES.across);
  const heads = down + getFrames(SHARES.down);
  const fade = motion.reveal.easing;
  const travel = getLandingEasingFromCurve(motion.travel.easing);
  const markFrames = motion.scale(MARK_FRAMES);
  return {
    marked: getCueProgress({
      ...{ frame, cue: mark, frames: markFrames, easing: fade },
      last: mark + MARK_FRAMES,
    }),
    gone: getSteadyProgress({ frame, from: leave, to: across, easing: fade }),
    across: getSteadyProgress({
      frame,
      from: across,
      to: down,
      easing: travel,
    }),
    down: getSteadyProgress({ frame, from: down, to: heads, easing: travel }),
    heads: getSteadyProgress({
      ...{ frame, from: heads, easing: fade },
      to: heads + getFrames(SHARES.heads),
    }),
    isCommitted: frame >= commit,
  };
}

/**
 * The timing of the whole graphic on one frame. A path of one level never
 * starts the second narrowing.
 */
export function getDrillMoment({
  frame,
  motion,
  numLevels,
}: Readonly<Clock & { numLevels: number }>): DrillMoment {
  const { overview, overviewReady, group, subgroup } = DRILL_CUES;
  return {
    overview: getCueProgress({
      frame,
      cue: overview,
      frames: motion.scale(OVERVIEW_FRAMES),
      last: overviewReady,
      easing: motion.reveal.easing,
    }),
    group: _getStep({ frame, motion, cues: group }),
    subgroup:
      numLevels > 1 ? _getStep({ frame, motion, cues: subgroup }) : STEP_AHEAD,
  };
}
