import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { CLASS_BREAK_CUES } from "./classBreakCues.constants";

type EasingFunction = (progress: number) => number;

const { leave, half, arrive } = CLASS_BREAK_CUES;
/** The length a curve is read in, and how closely its middle is found. */
const CURVE_LENGTH = 32;
const NUM_HALVINGS = 24;

function _getCurveProgress({
  time,
  easing,
}: Readonly<{ time: number; easing: EasingFunction }>): number {
  return getSteadyProgress({
    ...{ frame: time * CURVE_LENGTH, from: 0, to: CURVE_LENGTH },
    easing,
  });
}

/** When a curve has covered half of its way, as a share of its time. */
export function getCurveMiddle(easing: EasingFunction): number {
  const { early, late } = Array.from({ length: NUM_HALVINGS }).reduce<{
    early: number;
    late: number;
  }>(
    (span) => {
      const time = (span.early + span.late) / 2;
      return _getCurveProgress({ time, easing }) < 0.5
        ? { ...span, early: time }
        : { ...span, late: time };
    },
    { early: 0, late: 1 },
  );
  return (early + late) / 2;
}

/** A rising cubic between two points with a given speed at either end. */
function _getCubic({
  share,
  from,
  to,
  leaving,
  arriving,
}: Readonly<
  Record<"share" | "from" | "to" | "leaving" | "arriving", number>
>): number {
  const rest = 1 - share;
  return (
    from * rest * rest * (1 + 2 * share) +
    to * share * share * (3 - 2 * share) +
    leaving * share * rest * rest -
    arriving * share * share * rest
  );
}

/** The time on the theme's curve, which is at its middle on the half cue. */
function _getCurveTime({
  frame,
  middle,
}: Readonly<{ frame: number; middle: number }>): number {
  const [early, late] = [half - leave, arrive - half];
  const [first, second] = [middle / early, (1 - middle) / late];
  // The harmonic mean of both speeds keeps the time running forward.
  const passing =
    first + second === 0 ? 0 : (2 * first * second) / (first + second);
  return frame < half
    ? _getCubic({
        share: (frame - leave) / early,
        ...{ from: 0, to: middle },
        ...{ leaving: middle, arriving: passing * early },
      })
    : _getCubic({
        share: (frame - half) / late,
        ...{ from: middle, to: 1 },
        ...{ leaving: passing * late, arriving: 1 - middle },
      });
}

/**
 * How far the border has gone from the first scheme to the second one. It
 * follows the theme's curve in one move, only ever goes on, and is exactly
 * half way on its cue.
 */
export function getBreakProgress({
  frame,
  easing,
  middle,
}: Readonly<{
  frame: number;
  easing: EasingFunction;
  /** The middle of the same curve. */
  middle: number;
}>): number {
  if (frame <= leave || frame >= arrive) {
    return frame <= leave ? 0 : 1;
  }
  if (frame === half) {
    return 0.5;
  }
  const time = _getCurveTime({ frame, middle });
  const progress = _getCurveProgress({ time, easing });
  return frame < half ? Math.min(0.5, progress) : Math.max(0.5, progress);
}
