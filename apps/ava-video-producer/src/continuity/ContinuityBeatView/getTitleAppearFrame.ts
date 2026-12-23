import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * The beat frame on which a title starts to appear: the authored part of the
 * incoming overlap, however long a theme or a speed makes it, or the first.
 */
export function getTitleAppearFrame({
  transition: { titleFrom = 0, frames, motion },
}: Readonly<Pick<ContinuityBeat, "transition">>): number {
  return Math.round(
    titleFrom * MotionSettings.getMotionDuration({ frames, options: motion }),
  );
}
