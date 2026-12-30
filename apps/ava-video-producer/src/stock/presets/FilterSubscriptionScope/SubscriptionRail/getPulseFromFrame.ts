import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SUBSCRIPTION_CUES } from "../subscriptionCues.constants";

/** How much of the way the pulse covers. */
const SHARE = 0.3;

/** The stretch of the way the pulse is on, and how much of it still shows. */
export type SubscriptionPulse = { from: number; to: number; opacity: number };

/**
 * The pulse on a frame, or undefined before it sets out and once it is gone.
 * It is at the end of every way on one frame, however long each of them is.
 */
export function getPulseFromFrame({
  frame,
  easing,
  fadeFrames,
}: Readonly<{
  frame: number;
  easing: (progress: number) => number;
  /** How long the theme lets something small take, for its last trace. */
  fadeFrames: number;
}>): SubscriptionPulse | undefined {
  const { pulse, pulseEnd, pulseGone } = SUBSCRIPTION_CUES;
  const gone = Math.min(pulseEnd + fadeFrames, pulseGone);
  if (frame < pulse || (frame > pulseEnd && frame >= gone)) {
    return undefined;
  }
  const to = getCueProgress({
    frame,
    cue: pulse,
    frames: pulseEnd - pulse,
    last: pulseEnd,
    easing,
  });
  const left = frame <= pulseEnd ? 1 : (gone - frame) / (gone - pulseEnd);
  return { from: Math.max(0, to - SHARE), to, opacity: left };
}
