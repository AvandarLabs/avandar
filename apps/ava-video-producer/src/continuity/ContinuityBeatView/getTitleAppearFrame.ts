import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * The beat frame on which a title starts to appear. An authored frame counts at
 * normal speed, so a slower or faster overlap moves it by the same amount and
 * the title keeps its place in the transition.
 */
export function getTitleAppearFrame({
  titleAppearAt = 0,
  transition,
}: Readonly<Pick<ContinuityBeat, "titleAppearAt" | "transition">>): number {
  return MotionSettings.getMotionDuration({
    frames: titleAppearAt,
    options: transition.motion,
  });
}
