import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's first cue and the frame it is finished on. */
export type DuplicateSpan = { from: number; to: number };

/** The steps every group goes through together. */
export type DuplicateSchedule = {
  /** The titles, the group names and each row of cards come in. */
  entering: DuplicateSpan[];
  /** The cards of a group take the places they are compared in. */
  aligning: DuplicateSpan;
  /** A bracket or a rail joins the values of a group. */
  comparing: DuplicateSpan;
  /** The outcome shows: border, role and paint order. The bracket leaves. */
  deciding: DuplicateSpan;
  /** Alternatives close in, or the cards of a pair come into a level row. */
  folding: DuplicateSpan;
  /** The closed alternatives get their name. */
  naming: DuplicateSpan;
};

const ENTERING = { cue: 12, length: 12, mostStagger: 3 };
const ALIGNING = { cue: 24, length: 18 };
const COMPARING = { cue: 43, length: 18 };
const DECIDING = { cue: 71, length: 8 };
const FOLDING_FRAMES = 34;
const NAMING = { cue: 106, length: 8 };
/** The most a slow tempo may stretch a step: the slowest one a theme has. */
const MOST_STRETCH = 1.25;
/** The most records a group has. */
const NUM_ROWS = 3;

/**
 * Frames of every step under one theme's motion. The values are compared
 * before the outcome shows, and the alternatives get their name once they have
 * closed in, at any tempo. Read by `DuplicateReviewStack`.
 */
export function getDuplicateScheduleFromMotion(
  motion: VideoMotion,
): DuplicateSchedule {
  const makeSpan = ({
    cue,
    length,
  }: Readonly<{ cue: number; length: number }>): DuplicateSpan => {
    const longest = length * MOST_STRETCH;
    return { from: cue, to: cue + Math.min(longest, motion.scale(length)) };
  };
  // A tempo of 0 makes a stagger of none "not a number".
  const stagger = Math.min(motion.stagger.list || 0, ENTERING.mostStagger);
  const entering = Math.min(ENTERING.length, motion.reveal.duration);
  const aligning = makeSpan(ALIGNING);
  const folding = makeSpan({ cue: DECIDING.cue, length: FOLDING_FRAMES });
  return {
    entering: Array.from({ length: NUM_ROWS }, (_, row) => {
      const from = ENTERING.cue + row * stagger;
      return { from, to: from + entering };
    }),
    aligning: {
      from: aligning.from,
      to: Math.min(aligning.to, ALIGNING.cue + ALIGNING.length),
    },
    comparing: makeSpan(COMPARING),
    deciding: makeSpan(DECIDING),
    folding,
    naming: makeSpan({
      ...NAMING,
      cue: Math.max(NAMING.cue, folding.to),
    }),
  };
}
