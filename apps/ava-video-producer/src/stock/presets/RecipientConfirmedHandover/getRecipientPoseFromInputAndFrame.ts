import { Motion } from "../../../motion";
import { getHandoverPositionFromInputAndFrame } from "./getHandoverPositionFromInputAndFrame";
import {
  getHandoverTravel,
  type getHandoverSchedule,
} from "./getHandoverSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

function _getHandProgress({
  frame,
  motion,
  selection,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  selection: ReturnType<typeof getHandoverSchedule>[number];
}>): { approach: number; release: number } {
  const approach = getHandoverTravel({
    frame,
    from: selection.reach,
    to: selection.move,
    easing: motion.entrance.easing,
  });
  const release = getHandoverTravel({
    frame,
    from: selection.dock,
    to: selection.release,
    easing: motion.depart.easing,
  });
  return { approach, release };
}

/** Samples the recipient's reach, grip and release beside the mat. */
export function getRecipientPoseFromInputAndFrame({
  selections,
  frame,
  motion,
}: Readonly<{
  selections: ReturnType<typeof getHandoverSchedule>;
  frame: number;
  motion: VideoMotion;
}>): { x: number; y: number; handX: number; handY: number } {
  const selection =
    selections
      .filter((unit) => {
        return unit.reach <= frame;
      })
      .at(-1) ?? selections[0];
  const ordinal = selections.indexOf(selection);
  const unit = getHandoverPositionFromInputAndFrame({
    ...selection,
    selection,
    frame,
    motion,
  });
  const rowY = 184 + selection.contentIndex * 78;
  const previousRow = selections[Math.max(0, ordinal - 1)].contentIndex;
  const { approach, release } = _getHandProgress({ selection, frame, motion });
  const grip = approach * (1 - release);
  const x = 454;
  const y = Motion.mix({
    t: approach,
    from: 216 + previousRow * 78,
    to: rowY + 32,
  });
  return {
    x,
    y,
    handX: Motion.mix({ t: grip, from: x - 16, to: unit.x + 12 }),
    handY:
      Motion.mix({ t: grip, from: y + 9, to: unit.y }) -
      34 * Math.sin(Math.PI * release),
  };
}
