import { Motion } from "../../../motion";
import type { Input } from "./ChosenServiceAccess.schema";
import type {
  ServiceEntranceLayout,
  ServicePlace,
} from "./getServiceAccessLayout/getServiceAccessLayout";

/** Where a barrier is, as a path, and the handle it is moved by. */
export type ServiceBarrierPose = { path: string; handle: ServicePlace };

/**
 * The handle of a ramp: how far along it from its hinge, and how far off it.
 * It stands out on the side that comes to lie underneath, so that wheels and
 * feet go over the ramp and never over the handle.
 */
const RAMP_HANDLE = { along: 14, under: 10 };
/** The block in front of a level door, and how far it slides. */
const BLOCK = { left: -30, width: 60, height: 38, slide: 90 };
/** The block's handle, from its lower left corner. */
const BLOCK_HANDLE = { x: 50, y: -19 };

/** A stiff ramp, with its handle, that swings from upright onto the landing. */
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
  const getPlace = ({
    along,
    under,
  }: Readonly<typeof RAMP_HANDLE>): ServicePlace => {
    return {
      x: hinge.x - along * Math.sin(angle) - under * Math.cos(angle),
      y: hinge.y - along * Math.cos(angle) + under * Math.sin(angle),
    };
  };
  const tip = progress === 1 ? foot : getPlace({ along: length, under: 0 });
  const bracket = getPlace({ ...RAMP_HANDLE, under: 0 });
  const handle = getPlace(RAMP_HANDLE);
  return {
    path: `M${hinge.x} ${hinge.y} L${tip.x} ${tip.y} M${bracket.x} ${bracket.y} L${handle.x} ${handle.y}`,
    handle,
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
