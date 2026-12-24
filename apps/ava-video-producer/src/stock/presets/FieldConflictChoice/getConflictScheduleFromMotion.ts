import { prop } from "@avandar/utils";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./FieldConflictChoice.schema";

/** A step's first cue and the frame it is finished on. */
export type ConflictSpan = { from: number; to: number };

/** The steps of one field's row. */
export type ConflictRowSchedule = {
  /** Its name and both values come in. */
  entering: ConflictSpan;
  /** The choice, or the need for a review, shows. */
  deciding: ConflictSpan;
  /** On a rail the chosen card goes to the left place, the other one right. */
  sliding: ConflictSpan;
};

/** Every row in the input's order, and the title over them. */
export type ConflictSchedule = {
  title: ConflictSpan;
  rows: ConflictRowSchedule[];
};

const TITLE_CUE = 12;
/** The last of four rows starts to come in here. */
const LAST_ROW_CUE = 29;
const ENTERING_FRAMES = 12;
/** The first resolved row's decision and slide, and what each takes. */
const DECIDING = { cue: 42, length: 8, leastStagger: 3, mostStagger: 6 };
const SLIDING = { cue: 63, length: 28, leastStagger: 2, mostStagger: 4 };
/** Rows without a choice ask for a review together. */
const REVIEW_CUE = 54;
/** The most a slow tempo may stretch a step: the slowest one a theme has. */
const MOST_STRETCH = 1.25;

/** A theme's stagger, never so short that two rows are decided as one. */
function _getStagger({
  wanted,
  leastStagger,
  mostStagger,
}: Readonly<{
  wanted: number;
  leastStagger: number;
  mostStagger: number;
}>): number {
  return Math.min(mostStagger, Math.max(leastStagger, wanted));
}

/**
 * Frames of every row under one theme's motion. Only resolved rows count for
 * the order of the decisions, so an open row between two of them leaves no
 * pause. Every row is decided well before its cards slide, at any tempo. Read
 * by `FieldConflictChoice`.
 */
export function getConflictScheduleFromMotion({
  motion,
  fields,
}: Readonly<{
  motion: VideoMotion;
  fields: Input["fields"];
}>): ConflictSchedule {
  const makeSpan = ({
    from,
    length,
  }: Readonly<{ from: number; length: number }>): ConflictSpan => {
    const longest = length * MOST_STRETCH;
    return { from, to: from + Math.min(longest, motion.scale(length)) };
  };
  // A tempo of 0 makes a stagger of none "not a number".
  const stagger = motion.stagger.list || 0;
  const rowStagger = Math.min(stagger, (LAST_ROW_CUE - TITLE_CUE) / 4);
  const decidingStagger = _getStagger({ wanted: stagger * 3, ...DECIDING });
  const slidingStagger = _getStagger({ wanted: stagger * 2, ...SLIDING });
  const entering = Math.min(ENTERING_FRAMES, motion.reveal.duration);
  const choices = fields.map(prop("chosenSourceId"));
  return {
    title: { from: TITLE_CUE, to: TITLE_CUE + entering },
    rows: choices.map((choice, index) => {
      const from = TITLE_CUE + index * rowStagger;
      const place = choices.slice(0, index).filter((earlier) => {
        return earlier !== null;
      }).length;
      const { length } = DECIDING;
      return {
        entering: { from, to: from + entering },
        deciding: makeSpan({
          from:
            choice === null
              ? REVIEW_CUE
              : DECIDING.cue + place * decidingStagger,
          length,
        }),
        sliding: makeSpan({
          from: SLIDING.cue + place * slidingStagger,
          length: SLIDING.length,
        }),
      };
    }),
  };
}
