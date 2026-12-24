import { Motion } from "../../../../motion";
import { getServiceFloorYFromX } from "../getServiceFloorYFromX";
import { getServiceWheelCenterYFromWheelGeometry } from "../getServiceWheelCenterYFromWheelGeometry";
import type { Input } from "../ChosenServiceAccess.schema";
import type {
  ServiceAccessLayout,
  ServicePlace,
} from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ServiceAccessMoment } from "../getServiceAccessMoment/getServiceAccessMoment";

/** Where the parts of the participant are on one frame. */
export type AccessParticipantPose = {
  /** The person's own place: under the head, at the feet. */
  x: number;
  y: number;
  shoulder: ServicePlace;
  /** The near hand points and pushes. The far one stays at its work. */
  nearHand: ServicePlace;
  farHand: ServicePlace;
  /** The two wheels, and how far the big one has turned, in radians. */
  wheels: { rear: ServicePlace; front: ServicePlace; turn: number };
  feet: readonly [ServicePlace, ServicePlace];
};

/** The wheels, seen from the person's own place. */
export const WHEELS = {
  /** The big wheel, which the person pushes. */
  rear: { x: -6, radius: 20 },
  /** The small wheel under the feet. */
  front: { x: 27, radius: 5 },
} as const;
/** How high the person sits over the middle of the big wheel. */
const SEAT_DROP = 17;
const SHOULDER_HEIGHT = 41;
/** How far a pointing arm reaches from the shoulder. */
const POINTING_REACH = 46;
/** One push of the wheels, or one step on foot. */
const STRIDE = { length: 8, speed: 0.7 };
/** How far a push takes a hand around the wheel for its length. */
const PUSH_ANGLE = 0.08;
/** The far hand holds the rim further forward than the near one. */
const FAR_HAND_ANGLE = 0.85;
const STANDING_FOOT = 12;
const RESTING_HAND = { x: 12, height: 29 };

type PoseOptions = Readonly<{
  mobility: Input["participantMobility"];
  layout: ServiceAccessLayout;
  moment: Pick<ServiceAccessMoment, "pointing" | "entering">;
  frame: number;
  /** The stroke of the wheels, which stand on their outer edge. */
  wheelStroke: number;
}>;

/** Both wheels where they rest on the floor. */
function _getWheels({
  x,
  startX,
  floor,
  wheelStroke,
}: Readonly<{
  x: number;
  startX: number;
  floor: readonly ServicePlace[];
  wheelStroke: number;
}>): AccessParticipantPose["wheels"] {
  const [rear, front] = [WHEELS.rear, WHEELS.front].map((wheel) => {
    const wheelX = x + wheel.x;
    const radius = wheel.radius + wheelStroke / 2;
    return {
      x: wheelX,
      y: getServiceWheelCenterYFromWheelGeometry({ x: wheelX, radius, floor }),
    };
  });
  return { rear, front, turn: (x - startX) / WHEELS.rear.radius };
}

type WorkingHandsOptions = Readonly<{
  mobility: Input["participantMobility"];
  x: number;
  y: number;
  rear: ServicePlace;
  stride: number;
}>;

/** Where both hands are while neither of them points. */
function _getWorkingHands({
  mobility,
  x,
  y,
  rear,
  stride,
}: WorkingHandsOptions): [ServicePlace, ServicePlace] {
  if (mobility === "walking") {
    return [1, -1].map((side) => {
      return {
        x: x + side * (RESTING_HAND.x + stride),
        y: y - RESTING_HAND.height,
      };
    }) as [ServicePlace, ServicePlace];
  }
  const top = -Math.PI / 2 + stride * PUSH_ANGLE;
  return [top, top + FAR_HAND_ANGLE].map((angle) => {
    return {
      x: rear.x + Math.cos(angle) * WHEELS.rear.radius,
      y: rear.y + Math.sin(angle) * WHEELS.rear.radius,
    };
  }) as [ServicePlace, ServicePlace];
}

/** The hand of an arm that points at the middle of a door. */
function _getPointingHand({
  shoulder,
  chosen: { x, door },
}: Readonly<{
  shoulder: ServicePlace;
  chosen: ServiceAccessLayout["chosen"];
}>): ServicePlace {
  const aim = {
    x: x - shoulder.x,
    y: (door.top + door.threshold) / 2 - shoulder.y,
  };
  const share = POINTING_REACH / Math.hypot(aim.x, aim.y);
  return { x: shoulder.x + share * aim.x, y: shoulder.y + share * aim.y };
}

/** Where `AccessParticipant` draws every part of the person on a frame. */
export function getAccessParticipantPose({
  mobility,
  layout: { chosen, floor, startX },
  moment: { pointing, entering },
  frame,
  wheelStroke,
}: PoseOptions): AccessParticipantPose {
  const x = Motion.mix({ t: entering, from: startX, to: chosen.x });
  const stride =
    Math.sin(Math.PI * entering) *
    Math.sin(frame * STRIDE.speed) *
    STRIDE.length;
  const wheels = _getWheels({ x, startX, floor, wheelStroke });
  const y =
    mobility === "wheelchair"
      ? wheels.rear.y + SEAT_DROP
      : getServiceFloorYFromX({ x, floor });
  const shoulder = { x, y: y - SHOULDER_HEIGHT };
  const [workingHand, farHand] = _getWorkingHands({
    ...{ mobility, x, y, stride },
    rear: wheels.rear,
  });
  const pointingHand = _getPointingHand({ shoulder, chosen });
  const feet = [-1, 1].map((side) => {
    const footX = x + side * (STANDING_FOOT + stride);
    return { x: footX, y: getServiceFloorYFromX({ x: footX, floor }) };
  }) as [ServicePlace, ServicePlace];
  return {
    x,
    y,
    shoulder,
    farHand,
    wheels,
    feet,
    nearHand: {
      x: Motion.mix({ t: pointing, from: workingHand.x, to: pointingHand.x }),
      y: Motion.mix({ t: pointing, from: workingHand.y, to: pointingHand.y }),
    },
  };
}
