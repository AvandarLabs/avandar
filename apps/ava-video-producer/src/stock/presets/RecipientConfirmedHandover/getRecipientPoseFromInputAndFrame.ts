import { Motion } from "../../../motion";
import { getHandoverPositionFromInputAndFrame } from "./getHandoverPositionFromInputAndFrame";
import {
  getHandoverTravel,
  type getHandoverSchedule,
} from "./handoverScheduleHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { propLte } from "@avandar/utils";

type PoseOptions = {
  selections: ReturnType<typeof getHandoverSchedule>;
  frame: number;
  motion: VideoMotion;
};

/** The recipient's lane between the mat and the basket. */
const BODY_X = 480;

/** How far the hand is on its way to the unit, from its rest at the side. */
function _getGrip({
  frame,
  motion,
  selection,
}: Readonly<{
  frame: number;
  motion: VideoMotion;
  selection: PoseOptions["selections"][number];
}>): { grip: number; release: number } {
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
  return { grip: approach * (1 - release), release };
}

/** The recipient walks to the next good once the last unit has docked. */
function _getShoulderY({
  selections,
  frame,
  motion,
}: Readonly<PoseOptions>): number {
  return selections.reduce(
    (y, { contentIndex, move }, ordinal) => {
      const previous = selections[ordinal - 1] ?? selections[0];
      const walked = getHandoverTravel({
        frame,
        from: previous.dock,
        to: move,
        easing: motion.travel.easing,
      });
      return ordinal === 0
        ? y
        : y + 78 * (contentIndex - previous.contentIndex) * walked;
    },
    200 + 78 * selections[0].contentIndex,
  );
}

/** Samples the recipient's walk, reach, grip and release beside the mat. */
export function getRecipientPoseFromInputAndFrame({
  selections,
  frame,
  motion,
}: Readonly<PoseOptions>): {
  x: number;
  y: number;
  handX: number;
  handY: number;
} {
  const selection =
    selections
      .filter(propLte("reach", frame))
      .at(-1) ?? selections[0];
  const unit = getHandoverPositionFromInputAndFrame({
    ...selection,
    selection,
    frame,
    motion,
  });
  const y = _getShoulderY({ selections, frame, motion });
  const { grip, release } = _getGrip({ selection, frame, motion });
  return {
    x: BODY_X,
    y,
    handX: Motion.mix({ t: grip, from: BODY_X - 10, to: unit.x + 12 }),
    handY:
      Motion.mix({ t: grip, from: y + 12, to: unit.y }) -
      14 * Math.sin(Math.PI * release),
  };
}
