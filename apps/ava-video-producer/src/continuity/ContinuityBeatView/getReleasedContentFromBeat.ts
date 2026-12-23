import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * A beat's content as its renderer plays it. A held diagram is released on its
 * authored beat frame, or once the incoming overlap has finished if that is
 * later, so it never moves while a longer or slowed transition uncovers it.
 * Any other content is returned as it is.
 */
export function getReleasedContentFromBeat({
  content,
  transition,
}: Readonly<
  Pick<ContinuityBeat, "content" | "transition">
>): ContinuityBeat["content"] {
  if (content.kind !== "stock" || !content.clock) {
    return content;
  }
  const overlap = MotionSettings.getMotionDuration({
    frames: transition.frames,
    options: transition.motion,
  });
  const { holdFrame, releaseAt } = content.clock;
  return {
    ...content,
    clock: { holdFrame, releaseAt: Math.max(releaseAt, overlap) },
  };
}
