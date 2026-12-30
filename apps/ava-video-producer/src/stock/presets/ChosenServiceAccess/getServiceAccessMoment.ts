import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** How far each part of the story is, from 0 to 1, on one frame. */
export type ServiceAccessMoment = {
  /** The participant's arm: 1 while it points at the chosen door. */
  pointing: number;
  /** Whether the gesture lasts, on its way out and back included. */
  isChoosing: boolean;
  /** Whether the chosen entrance answers the choice. */
  isChosen: boolean;
  /** The staff's hand: 1 while it is on the barrier's handle. */
  gripping: number;
  /** How far the barrier is out of the way. At 1 the entrance is ready. */
  clearing: number;
  /** How far the participant is from the start to the inside. */
  entering: number;
};

/**
 * The frames a step answers on and is done by at the latest. The steps stay
 * in this order under every theme: a slow one is cut short at `last`, and the
 * next one waits for it.
 */
const STEPS = {
  point: { from: 24, frames: 6, last: 30 },
  choice: { from: 30 },
  lower: { from: 37, frames: 6, last: 43 },
  grip: { from: 44, frames: 5, last: 50 },
  clear: { frames: 27, last: 77 },
  release: { from: 78, frames: 8, last: 88 },
  enter: { from: 78, frames: 37, last: 115 },
} as const;

/** What happens on a frame: the choice, then the change, then the entry. */
export function getServiceAccessMoment({
  frame,
  motion,
}: Readonly<{
  frame: number;
  motion: Pick<VideoMotion, "scale" | "travel">;
}>): ServiceAccessMoment {
  const { easing } = motion.travel;
  const { point, choice, lower, grip, clear, release, enter } = STEPS;
  const getProgress = ({
    from,
    frames,
    last,
  }: Readonly<{ from: number; frames: number; last: number }>): number => {
    const to = Math.min(from + motion.scale(frames), last);
    return getSteadyProgress({ frame, from, to, easing });
  };
  const gripped = Math.min(grip.from + motion.scale(grip.frames), grip.last);
  const pointed = getCueProgress({
    frame,
    cue: point.from,
    frames: motion.scale(point.frames),
    last: point.last,
    easing,
  });
  return {
    pointing: pointed - getProgress(lower),
    isChoosing: frame >= point.from && frame < grip.from,
    isChosen: frame >= choice.from,
    gripping: getProgress(grip) - getProgress(release),
    clearing: getProgress({ ...clear, from: gripped }),
    entering: getProgress(enter),
  };
}
