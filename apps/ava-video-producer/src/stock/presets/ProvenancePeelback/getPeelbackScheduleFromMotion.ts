import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** A step's first cue and the frame it is finished on. */
export type PeelbackSpan = { from: number; to: number };

/** Every step of the peelback, each one after whatever causes it. */
export type PeelbackSchedule = {
  /** Frames between two sheets of the opening stack. */
  sheetStagger: number;
  /** The claim comes in. */
  claim: PeelbackSpan;
  /** The first sheet of the stack comes in behind it. */
  sheets: PeelbackSpan;
  /** The citation mark comes in on the claim. */
  mark: PeelbackSpan;
  /** The claim lifts and every sheet goes to its place. */
  peeling: PeelbackSpan;
  /** The selected passage comes in, word by word of the citation. */
  title: PeelbackSpan;
  locator: PeelbackSpan;
  excerpt: PeelbackSpan;
  /** The claim is tied to the passage. */
  link: PeelbackSpan;
  underline: PeelbackSpan;
  /** The other sheets show their words, and both ends take the accent. */
  others: PeelbackSpan;
};

type StepName = Exclude<
  keyof PeelbackSchedule,
  "sheetStagger" | "claim" | "sheets" | "mark"
>;

const OPENING = { claim: 12, sheets: 16, lastSheet: 24, mark: 25, length: 12 };
/** Each later step's earliest cue and its length at the standard tempo. */
const STEPS: ReadonlyArray<
  Readonly<{ name: StepName; cue: number; length: number }>
> = [
  { name: "peeling", cue: 38, length: 40 },
  { name: "title", cue: 79, length: 4 },
  { name: "locator", cue: 83, length: 4 },
  { name: "excerpt", cue: 87, length: 4 },
  { name: "link", cue: 91, length: 4 },
  { name: "underline", cue: 95, length: 4 },
  { name: "others", cue: 100, length: 12 },
];
/** The most a slow tempo may stretch a step: the slowest one a theme has. */
const MOST_STRETCH = 1.25;
/** The frame the sheets set out on, which no tempo or loop fade moves. */
const PEELING_CUE = 38;
const LOOP_FRAMES = 180;
/** Reading time kept between the last change and the loop fade. */
const HOLD_FRAMES = 12;

/** Cues of the steps after the opening stack, in order. */
function _getStepSpans(motion: VideoMotion): Record<StepName, PeelbackSpan> {
  const spans = STEPS.reduce<Array<PeelbackSpan & { name: StepName }>>(
    (earlier, { name, cue, length }) => {
      const from = Math.max(cue, earlier.at(-1)?.to ?? cue);
      const longest = Math.min(length * MOST_STRETCH, motion.scale(length));
      return [...earlier, { name, from, to: from + longest }];
    },
    [],
  );
  const end = spans[spans.length - 1].to;
  const latestEnd = LOOP_FRAMES - motion.loopFade.graphic - HOLD_FRAMES;
  // A loop fade longer than any theme's draws the steps together.
  const squeeze = Math.min(
    1,
    Math.max(0, latestEnd - PEELING_CUE) / (end - PEELING_CUE),
  );
  const place = (frame: number): number => {
    return PEELING_CUE + (frame - PEELING_CUE) * squeeze;
  };
  return Object.fromEntries(
    spans.map(({ name, from, to }) => {
      return [name, { from: place(from), to: place(to) }];
    }),
  ) as Record<StepName, PeelbackSpan>;
}

/**
 * Frames of every step under one theme's motion. A step starts on its own cue
 * or once the step before it has ended, whichever is later, so no sheet shows
 * a word before it stands clear of the claim, at any tempo. Read by every part
 * of `ProvenancePeelback`.
 */
export function getPeelbackScheduleFromMotion(
  motion: VideoMotion,
): PeelbackSchedule {
  const length = Math.min(OPENING.length, motion.reveal.duration);
  const open = (from: number): PeelbackSpan => {
    return { from, to: from + length };
  };
  // Three sheets at most, and a tempo of 0 makes no stagger "not a number".
  const widest = (OPENING.lastSheet - OPENING.sheets) / 2;
  return {
    ..._getStepSpans(motion),
    sheetStagger: Math.min(widest, motion.stagger.list || 0),
    claim: open(OPENING.claim),
    sheets: open(OPENING.sheets),
    mark: open(OPENING.mark),
  };
}
