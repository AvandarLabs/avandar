import { Motion } from "../../../motion";
import {
  getHandoverTravel,
  type getHandoverSchedule,
} from "./getHandoverSchedule";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

type GetHandoverPositionFromInputAndFrameOptions = {
  frame: number;
  contentIndex: number;
  unitIndex: number;
  selection: ReturnType<typeof getHandoverSchedule>[number] | undefined;
  motion: VideoMotion;
};

/** Samples one offered unit's trip from the shelf to the basket. */
export function getHandoverPositionFromInputAndFrame({
  frame,
  contentIndex,
  unitIndex,
  selection,
  motion,
}: Readonly<GetHandoverPositionFromInputAndFrameOptions>): {
  x: number;
  y: number;
  travel: number;
} {
  const shelfX = 205 + unitIndex * 37;
  const rowY = 184 + contentIndex * 78;
  if (!selection) {
    return { x: shelfX, y: rowY, travel: 0 };
  }
  const travel = getHandoverTravel({
    frame,
    from: selection.move,
    to: selection.dock,
    easing: motion.travel.easing,
  });
  const lift = Math.min(1, travel / 0.18);
  const across = Math.max(0, Math.min(1, (travel - 0.18) / 0.64));
  const lower = Math.max(0, (travel - 0.82) / 0.18);
  return {
    x: Motion.mix({ t: across, from: shelfX, to: 638 - unitIndex * 32 }),
    y: rowY - 38 * (lift - lower),
    travel,
  };
}
