import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's first cue and the frame it is finished on. */
export type SpliceSpan = { from: number; to: number };

/** Every step of the splice, each one after whatever causes it. */
export type SpliceSchedule = {
  /** Frames between two original cards of the opening chain. */
  chainStagger: number;
  /** The first card of the original chain comes in. */
  chain: SpliceSpan;
  /** The new card, its caption and the accent on its joint come in. */
  raising: SpliceSpan;
  /** The joint opens. */
  opening: SpliceSpan;
  /** The outline of the landing place comes in while the gap widens. */
  outline: SpliceSpan;
  /** The new card comes down. Both new joints attach on its last frame. */
  landing: SpliceSpan;
  /** The caption leaves. */
  retiring: SpliceSpan;
  /** The preview opens, then shows one value after the other. */
  panel: SpliceSpan;
  before: SpliceSpan;
  after: SpliceSpan;
};

type StepName = Exclude<
  keyof SpliceSchedule,
  "chainStagger" | "chain" | "outline"
>;

/** The first card of the chain shows on this frame. */
const CHAIN_CUE = 12;
/** The frame the last card of the chain has to start on. */
const LAST_CHAIN_CUE = 22;
/** Each later step's earliest cue and its length at the standard tempo. */
const STEPS: ReadonlyArray<
  Readonly<{ name: StepName; cue: number; length: number }>
> = [
  { name: "raising", cue: 23, length: 12 },
  { name: "opening", cue: 38, length: 22 },
  { name: "landing", cue: 64, length: 22 },
  { name: "retiring", cue: 86, length: 8 },
  { name: "panel", cue: 95, length: 10 },
  { name: "before", cue: 105, length: 6 },
  { name: "after", cue: 111, length: 5 },
];
/** The most a slow tempo may stretch a step: the slowest one a theme has. */
const MOST_STRETCH = 1.25;
/** The frame the joint opens on, which no tempo or loop fade moves. */
const OPENING_CUE = 38;
/** The outline shows on the first frame the gap is wider than the joint. */
const OUTLINE = { cue: OPENING_CUE + 1, length: 4 };
const LOOP_FRAMES = 180;
/** Reading time kept between the last change and the loop fade. */
const HOLD_FRAMES = 12;

/**
 * Frames of every step under one theme's motion. A step starts on its own cue
 * or once the step before it has ended, whichever is later, so a slow tempo
 * never lets a joint attach to a card that is still on its way. Read by
 * `PipelineStepSplice` and `getSpliceGeometryFromInputAndFrame`.
 */
export function getSpliceScheduleFromMotion({
  motion,
  numOriginals,
}: Readonly<{ motion: VideoMotion; numOriginals: number }>): SpliceSchedule {
  const getLength = (frames: number): number => {
    return Math.min(frames * MOST_STRETCH, motion.scale(frames));
  };
  const spans = STEPS.reduce<Array<SpliceSpan & { name: StepName }>>(
    (earlier, { name, cue, length }) => {
      const from = Math.max(cue, earlier.at(-1)?.to ?? cue);
      return [...earlier, { name, from, to: from + getLength(length) }];
    },
    [],
  );
  const end = spans[spans.length - 1].to;
  const latestEnd = LOOP_FRAMES - motion.loopFade.graphic - HOLD_FRAMES;
  // A loop fade longer than any theme's draws the late steps together.
  const squeeze = Math.min(
    1,
    Math.max(0, latestEnd - OPENING_CUE) / (end - OPENING_CUE),
  );
  const place = (frame: number): number => {
    return frame <= OPENING_CUE
      ? frame
      : OPENING_CUE + (frame - OPENING_CUE) * squeeze;
  };
  const steps = Object.fromEntries(
    spans.map(({ name, from, to }) => {
      return [name, { from: place(from), to: place(to) }];
    }),
  ) as Record<StepName, SpliceSpan>;
  // A tempo of 0 makes a stagger of none "not a number".
  const widest = (LAST_CHAIN_CUE - CHAIN_CUE) / Math.max(1, numOriginals - 1);
  const chainStagger = Math.min(widest, motion.stagger.list || 0);
  const revealLength = Math.min(getLength(12), motion.reveal.duration);
  return {
    ...steps,
    outline: {
      from: place(OUTLINE.cue),
      to: place(OUTLINE.cue + getLength(OUTLINE.length)),
    },
    chainStagger,
    chain: { from: CHAIN_CUE, to: CHAIN_CUE + revealLength },
  };
}
