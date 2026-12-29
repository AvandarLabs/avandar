import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
/**
 * The beat frame from which its title is gone, or undefined to keep it. It
 * counts back from the outgoing overlap, wherever a theme puts that.
 */
export function getTitleClearFrame({
  plan,
  index,
}: Readonly<{ plan: ContinuityPlan; index: number }>): number | undefined {
  const { titleClearBefore } = plan.beats[index];
  if (titleClearBefore === undefined) {
    return undefined;
  }
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  const { start, end } = timeline[index];
  const departsAt = timeline[index + 1]?.start ?? end;
  return departsAt - start - titleClearBefore;
}
