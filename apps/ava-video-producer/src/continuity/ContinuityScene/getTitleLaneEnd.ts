import { MotionSettings } from "../../motion-components/MotionSettings/MotionSettings";
import type { ContinuityBeat } from "../continuitySchema/continuitySchema";
/**
 * The beat frame until which a title stands in the lane above its transition:
 * the overlap of a transition that moves only the diagrams, or zero.
 */
export function getTitleLaneEnd({
  transition: { scope, frames, motion },
}: Readonly<Pick<ContinuityBeat, "transition">>): number {
  return scope === "body"
    ? MotionSettings.getMotionDuration({ frames, options: motion })
    : 0;
}
