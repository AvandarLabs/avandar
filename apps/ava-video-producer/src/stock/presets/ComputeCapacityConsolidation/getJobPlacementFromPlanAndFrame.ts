import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { JobRectangle } from "./findJobRoute";
import type { JobTransferPlan, JobTransfer } from "./makeJobTransfersFromInput";

function _getTravelPoint({
  transfer,
  distance,
}: {
  transfer: JobTransfer;
  distance: number;
}) {
  let remaining = Math.max(0, Math.min(transfer.length, distance));
  const segmentIndex = transfer.points.slice(1).findIndex((point, index) => {
    const prior = transfer.points[index];
    const length = Math.abs(point.x - prior.x) + Math.abs(point.y - prior.y);
    if (remaining <= length) {
      return true;
    }
    remaining -= length;
    return false;
  });
  if (segmentIndex < 0) {
    return transfer.points.at(-1)!;
  }
  const prior = transfer.points[segmentIndex];
  const point = transfer.points[segmentIndex + 1];
  const length = Math.abs(point.x - prior.x) + Math.abs(point.y - prior.y);
  return {
    x: Motion.mix({
      t: length ? remaining / length : 1,
      from: prior.x,
      to: point.x,
    }),
    y: Motion.mix({
      t: length ? remaining / length : 1,
      from: prior.y,
      to: point.y,
    }),
  };
}

type GetJobPlacementFromPlanAndFrameOptions = {
  plan: JobTransferPlan;
  index: number;
  frame: number;
  motion: VideoMotion;
};

/** Intact blocks move one at a time along full-rectangle clearance routes. */
export function getJobPlacementFromPlanAndFrame({
  plan,
  index,
  frame,
  motion,
}: Readonly<GetJobPlacementFromPlanAndFrameOptions>):
  | JobRectangle
  | {
      height: number;
      x: number;
      y: number;
    } {
  const slot = plan.slots[index];
  if (!slot.isMoving) {
    return slot.initial;
  }
  if (frame <= 48) {
    return {
      ...slot.initial,
      y:
        slot.initial.y -
        160 * motion.ramp(frame, 36, motion.scale(12), motion.travel.easing),
    };
  }
  const order = plan.transfers.findIndex(propEq("index", index));
  const preceding = plan.transfers.slice(0, order).reduce((sum, transfer) => {
    return sum + transfer.length;
  }, 0);
  const distance =
    plan.totalLength *
      motion.ramp(frame, 48, motion.scale(60), motion.travel.easing) -
    preceding;
  return {
    ..._getTravelPoint({ transfer: plan.transfers[order], distance }),
    height: slot.initial.height,
  };
}
