import { Motion } from "../../../motion";
import { FLOOR_Y, OBJECT_SIDES, type Point } from "./remedyLayout.constants";
import type { Input } from "./GrievanceRemedyRetest.schema";

/** How far the locker's door stands open while its catch does not hold. */
const AJAR = (55 * Math.PI) / 180;
/** How much nearer to the viewer the edge of an open door is drawn. */
const NEARNESS = 15;
/** How far a press moves a door that will not stay shut. */
const MOST_CLOSED = 0.8;
/** How far the handle is from the door's edge, and how high it is. */
const HANDLE = { inset: 9, y: 370 };
/** The top of the lamp's switch, and how far it goes down. */
const SWITCH = { x: 452, y: 410, depth: 4 };

/** The locker's operated door on one frame. */
export type DoorPose = {
  /** The free edge, which the handle is on. */
  edgeX: number;
  /** How far the edge reaches past the frame, above and below. */
  overhang: number;
};

/** What the object looks like, and where a hand has to be to work it. */
export type ObjectPose = {
  door: DoorPose;
  /** From 0, dark, to 1, lit. */
  light: number;
  /** The handle or the switch. */
  control: Point;
};

/** The two presses, each from 0 to 1. */
type Presses = {
  first: number;
  second: number;
  isWorking: boolean;
};

function _getDoor(closed: number): DoorPose {
  const angle = AJAR * (1 - closed);
  const [hingeX, right] = OBJECT_SIDES;
  return {
    edgeX: hingeX + ((right - hingeX) / 2) * Math.cos(angle),
    overhang: NEARNESS * Math.sin(angle),
  };
}

/**
 * The object after what has been pressed so far. A press gives way under the
 * hand and comes back, unless the repair holds: then the door stays shut or
 * the light stays on.
 */
export function getObjectPose({
  kind,
  first,
  second,
  isWorking,
}: Readonly<
  Presses & Readonly<{ kind: Input["object"]["kind"] }>
>): ObjectPose {
  const [bounce, secondBounce] = [first, second].map((press) => {
    return press === 1 ? 0 : Math.sin(Math.PI * press);
  });
  const result = isWorking ? second : 0;
  const door = _getDoor(
    isWorking && second > 0
      ? second
      : MOST_CLOSED * Math.max(bounce, secondBounce),
  );
  return {
    door,
    light: result,
    control:
      kind === "locker-latch"
        ? { x: door.edgeX - HANDLE.inset, y: HANDLE.y }
        : {
            x: SWITCH.x,
            y: Motion.mix({
              t: Math.max(bounce, secondBounce),
              from: SWITCH.y,
              to: SWITCH.y + SWITCH.depth,
            }),
          },
  };
}

/** The top of the locker. */
export const LOCKER_TOP = FLOOR_Y - 260;
