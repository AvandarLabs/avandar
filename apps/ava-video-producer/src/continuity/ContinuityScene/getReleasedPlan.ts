import { getReleasedContentFromBeat } from "../ContinuityBeatView/getReleasedContentFromBeat";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
/**
 * The plan with every held diagram on the clock it is played with, so that
 * whatever follows a beat's camera reads the same route the beat draws. A plan
 * without held diagrams is returned as it is.
 */
export function getReleasedPlan(plan: ContinuityPlan): ContinuityPlan {
  const isHeld = plan.beats.some(({ content }) => {
    return content.kind === "stock" && content.clock;
  });
  return isHeld
    ? {
        ...plan,
        beats: plan.beats.map((beat) => {
          return { ...beat, content: getReleasedContentFromBeat(beat) };
        }),
      }
    : plan;
}
