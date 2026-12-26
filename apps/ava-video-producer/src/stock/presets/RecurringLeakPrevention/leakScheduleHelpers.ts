import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./RecurringLeakPrevention.schema";

/** The last frame at rest and the frame a move lands on. */
export type Span = { from: number; to: number };

/** When something fades in, as `CueFadeIn` takes it. */
export type FadeIn = { cue: number; last: number; step: "reveal" };

/** What appears, and when it stands by under every theme. */
export const LEAK_CUES = {
  /** The pipe with its water, the drops and the worker. */
  setup: { cue: 12, last: 27, step: "reveal" },
  tray: { cue: 28, last: 34, step: "reveal" },
  containment: { cue: 36, last: 46, step: "reveal" },
  /** The seal or the wrench, in the worker's hand. */
  part: { cue: 72, last: 77, step: "reveal" },
  repair: { cue: 72, last: 82, step: "reveal" },
  /** The ring around the joint that is being worked on. */
  joint: { cue: 86, last: 94, step: "reveal" },
  test: { cue: 114, last: 122, step: "reveal" },
  result: { cue: 146, last: 150, step: "reveal" },
} as const satisfies Record<string, FadeIn>;

/** The frame from which no new drop leaves the joint. */
export const DROPS_STOP = 62;
/** The frame a new drop may leave the joint on, once water is back at it. */
export const DROPS_RESUME = 114;

/** When the worker, the water and the words move or go. */
export type LeakSchedule = {
  /** The hand goes to the tray, and slides it under the joint. */
  grab: Span;
  slide: Span;
  /** Both streams die down, and the hand lets the tray go. */
  drain: Span;
  /** The hand brings the seal or the wrench, and works with it. */
  carry: Span;
  gesture: Span;
  /** The hand comes back from the joint while the water returns. */
  goBack: Span;
  refill: Span;
  /** Each headline has gone before the next one comes. */
  containmentExit: Span;
  repairExit: Span;
  testExit: Span;
};

/**
 * Whether the test has words of its own. Otherwise the words of the repair
 * stay until the result is known.
 */
export function isTestNamed({
  showPhaseCaptions,
  retest,
}: Readonly<Pick<Input, "showPhaseCaptions" | "retest">>): boolean {
  return showPhaseCaptions && retest !== "not-tested";
}

/**
 * The steps under a theme's pace. Each starts on its own frame and takes at
 * most the frames kept for it, so no water is left when the repair begins, and
 * the repair is done when the water returns.
 */
export function getLeakSchedule({
  motion,
  input,
}: Readonly<{ motion: VideoMotion; input: Input }>): LeakSchedule {
  const getSpan = ({ from, to }: Span): Span => {
    return { from, to: Math.min(to, from + motion.scale(to - from)) };
  };
  return {
    grab: getSpan({ from: 28, to: 34 }),
    slide: getSpan({ from: 34, to: 48 }),
    drain: getSpan({ from: DROPS_STOP, to: 71 }),
    carry: getSpan({ from: 78, to: 86 }),
    gesture: getSpan({ from: 86, to: 101 }),
    goBack: getSpan({ from: 108, to: 118 }),
    refill: getSpan({ from: 108, to: 119 }),
    containmentExit: getSpan({ from: 62, to: 68 }),
    repairExit: isTestNamed(input)
      ? getSpan({ from: 108, to: 113 })
      : getSpan({ from: 140, to: 145 }),
    testExit: getSpan({ from: 140, to: 145 }),
  };
}
