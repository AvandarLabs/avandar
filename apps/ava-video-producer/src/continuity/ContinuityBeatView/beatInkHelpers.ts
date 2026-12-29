import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import { getSteadyProgress } from "../../stock/primitives/getSteadyProgress/getSteadyProgress";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { useVideoMotion } from "../../videoTheme/useVideoMotion";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";

/** Beat frames between which words may come or go. */
type InkSpan = { from: number; to: number };
/** How long a theme takes for a step, and on which curve. */
type MotionStep = Pick<
  ReturnType<typeof useVideoMotion>["reveal"],
  "duration" | "easing"
>;
/** When a beat's words come and go, on the beat's own clock. */
export type BeatInk = {
  /** From the cue of the first words to the end of the incoming overlap. */
  entrance?: InkSpan;
  /** From the start of the outgoing overlap until all words are gone. */
  exit?: InkSpan;
};

/**
 * When the overlaps around a beat let its words come and go, or undefined for
 * words that keep to their beat's layer. The authored parts are read from the
 * overlap as it is played, however long a theme or a speed makes it.
 */
export function getBeatInk({
  plan: { beats },
  index,
}: Readonly<{ plan: ContinuityPlan; index: number }>): BeatInk | undefined {
  const { ink, frames, motion } = beats[index].transition;
  const outgoingInk = beats[index + 1]?.transition.ink;
  if (!ink && !outgoingInk) {
    return undefined;
  }
  const timeline = ContinuityTimeline.getContinuityTimeline(beats);
  const { start, end } = timeline[index];
  const departsAt = (timeline[index + 1]?.start ?? end) - start;
  const overlap = MotionSettings.getMotionDuration({ frames, options: motion });
  return {
    // A cue at the very end still leaves the words a frame to appear in.
    entrance: ink && {
      from: Math.min(overlap - 1, Math.round(ink.inFrom * overlap)),
      to: overlap,
    },
    exit: outgoingInk && {
      from: departsAt,
      to: departsAt + Math.round(outgoingInk.outBy * (end - start - departsAt)),
    },
  };
}

/**
 * How strong a beat's words are on one of its frames. They appear and leave at
 * the theme's pace, but always within their span, and on their cue under any
 * curve the theme names.
 */
export function getInkStrength({
  ink: { entrance, exit },
  frame,
  motion: { reveal, depart },
}: Readonly<{
  ink: BeatInk;
  frame: number;
  motion: Readonly<{ reveal: MotionStep; depart: MotionStep }>;
}>): number {
  const appeared = entrance
    ? getSteadyProgress({
        frame,
        from: entrance.from,
        to: Math.min(entrance.to, entrance.from + reveal.duration),
        easing: reveal.easing,
      })
    : 1;
  const left = exit
    ? getSteadyProgress({
        frame,
        from: Math.max(exit.from, exit.to - depart.duration),
        to: exit.to,
        easing: depart.easing,
      })
    : 0;
  return appeared * (1 - left);
}
