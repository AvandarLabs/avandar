import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * The beat frame on which a title starts to appear: the authored part of the
 * incoming overlap, however long a theme or a speed makes it, or the first. A
 * part near the end still falls inside the overlap.
 */
export function getTitleAppearFrame({
  transition: { titleFrom = 0, frames, motion },
}: Readonly<Pick<ContinuityBeat, "transition">>): number {
  const overlap = MotionSettings.getMotionDuration({ frames, options: motion });
  return Math.max(0, Math.min(overlap - 1, Math.round(titleFrom * overlap)));
}
