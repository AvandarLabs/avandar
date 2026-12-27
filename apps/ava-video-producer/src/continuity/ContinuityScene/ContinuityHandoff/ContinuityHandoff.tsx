import { ContinuityTimeline } from "../../ContinuityTimeline/ContinuityTimeline";
import { BeatHandoff } from "./BeatHandoff";
import { hasBeatHandoff } from "./hasBeatHandoff";
import type { ContinuityPlan } from "../../continuitySchema/continuitySchema";
import type { useContinuityScene } from "../useContinuityScene";
import type { ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useContinuityScene>,
  "settings" | "morph" | "aperture"
> & { plan: ContinuityPlan; frame: number };
/**
 * Draws what stands above two overlapping beats: the band over a wipe's seam,
 * the ring around an aperture, and the title of a beat whose transition moves
 * only the diagrams. Other beats add nothing.
 */
export function ContinuityHandoff({
  plan,
  frame,
  settings,
  morph,
  aperture,
}: Readonly<Props>): ReactNode {
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  return plan.beats.map((beat, index) => {
    return index > 0 && hasBeatHandoff(beat) ? (
      <BeatHandoff
        key={beat.id}
        {...{ beat, index, plan, settings, morph, aperture }}
        beatFrame={frame - timeline[index].start}
        overlap={timeline[index - 1].end - timeline[index].start}
      />
    ) : null;
  });
}
