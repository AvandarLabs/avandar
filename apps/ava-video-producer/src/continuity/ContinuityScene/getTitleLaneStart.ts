import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
/**
 * The beat frame from which the scene draws a beat's title above the
 * transition, because the next beat holds it, or undefined for a title that
 * its beat draws to the end.
 */
export function getTitleLaneStart({
  plan: { beats },
  index,
}: Readonly<{ plan: ContinuityPlan; index: number }>): number | undefined {
  if (beats[index + 1]?.transition.title !== "held") {
    return undefined;
  }
  const timeline = ContinuityTimeline.getContinuityTimeline(beats);
  return timeline[index + 1].start - timeline[index].start;
}
