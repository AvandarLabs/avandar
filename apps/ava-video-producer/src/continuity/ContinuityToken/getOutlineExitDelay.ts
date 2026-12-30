import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * Frames a slower speed adds to the incoming overlap of a beat that authors its
 * outline's exit. The exit and the beat's product content both wait for them,
 * so the outline lands, then clears, and only then does the product act. Zero
 * for every other beat, whose content keeps its own clock.
 */
export function getOutlineExitDelay({
  token,
  transition,
}: Readonly<Pick<ContinuityBeat, "token" | "transition">>): number {
  if (token?.outlineClearBy === undefined) {
    return 0;
  }
  const overlap = MotionSettings.getMotionDuration({
    frames: transition.frames,
    options: transition.motion,
  });
  return Math.max(0, overlap - transition.frames);
}
