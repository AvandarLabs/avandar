import { Motion } from "../../../motion";
import type { Input } from "./ChosenServiceAccess.schema";
import type {
  ServiceEntranceLayout,
  ServicePlace,
} from "./getServiceAccessLayout/getServiceAccessLayout";

/** Where a barrier is, as a path, and the handle it is moved by. */
export type ServiceBarrierPose = { path: string; handle: ServicePlace };

/** From the hinge of a ramp to its handle. */
const RAMP_HANDLE = 16;
/** The block in front of a level door, and how far it slides. */
const BLOCK = { left: -30, width: 60, height: 38, slide: 90 };
/** The block's handle, from its lower left corner. */
const BLOCK_HANDLE = { x: 50, y: -19 };

/** A stiff ramp that swings from upright down onto the landing. */
function _getRampPose({
  entrance: { door, approach },
  progress,
}: Readonly<{
  entrance: ServiceEntranceLayout;
  progress: number;
}>): ServiceBarrierPose {
  const hinge = { x: door.left, y: door.threshold };
  const [, foot] = approach;
  const [run, rise] = [hinge.x - foot.x, foot.y - hinge.y];
  const length = Math.hypot(run, rise);
  const angle = progress * (Math.PI / 2 + Math.atan2(rise, run));
  const getPlace = (reach: number): ServicePlace => {
    return {
      x: hinge.x - reach * Math.sin(angle),
      y: hinge.y - reach * Math.cos(angle),
    };
  };
  const tip = progress === 1 ? foot : getPlace(length);
  return {
    path: `M${hinge.x} ${hinge.y} L${tip.x} ${tip.y}`,
    handle: getPlace(RAMP_HANDLE),
  };
}

/** A block that slides along the floor, out past the door's wall. */
function _getBlockPose({
  entrance: { x, door },
  progress,
}: Readonly<{
  entrance: ServiceEntranceLayout;
  progress: number;
}>): ServiceBarrierPose {
  const { width, height, slide } = BLOCK;
  const left = Motion.mix({
    t: progress,
    from: x + BLOCK.left,
    to: x + BLOCK.left + slide,
  });
  return {
    path: `M${left} ${door.threshold} h${width} v${-height} h${-width} Z`,
    handle: {
      x: left + BLOCK_HANDLE.x,
      y: door.threshold + BLOCK_HANDLE.y,
    },
  };
}

/**
 * What keeps a person out of an entrance, from in the way at 0 to out of the
 * way at 1. The staff's hand goes to its handle and moves with it.
 */
export function getServiceBarrierPose({
  accessChange,
  ...options
}: Readonly<{
  accessChange: Input["accessChange"];
  entrance: ServiceEntranceLayout;
  progress: number;
}>): ServiceBarrierPose {
  return accessChange === "unfold-ramp"
    ? _getRampPose(options)
    : _getBlockPose(options);
}
