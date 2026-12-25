import { Motion } from "../../../../motion";
import { getServiceFloorYFromX } from "../getServiceFloorYFromX";
import { getServiceWheelCenterYFromWheelGeometry } from "../getServiceWheelCenterYFromWheelGeometry";
import type { Input } from "../ChosenServiceAccess.schema";
import type {
  ServiceAccessLayout,
  ServicePlace,
} from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ServiceAccessMoment } from "../getServiceAccessMoment/getServiceAccessMoment";
import type { ParticipantArmPose } from "./getParticipantArmShape";

/** Where the parts of the participant are on one frame. */
export type AccessParticipantPose = {
  /** The person's own place: under the head, at the feet. */
  x: number;
  y: number;
  shoulder: ServicePlace;
  /** The near arm points and pushes. The far one stays at its work. */
  nearArm: ParticipantArmPose;
  farArm: ParticipantArmPose;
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
/** How far a pointing arm reaches from the shoulder, and how it bends. */
const POINTING_ARM = { reach: 46, bend: 0.13 };
/** One push of the wheels, or one step on foot. */
const STRIDE = { length: 8, speed: 0.7 };
/**
 * Where a hand holds the rim, as an angle from its top, and how far a push
 * takes it around for the length of a stride. The near hand stays in front of
 * the torso and the far one behind it, with both elbows over the wheel, so that
 * both arms are always in sight.
 */
const RIM_HOLDS = {
  near: { rest: 0.9, push: 0.02 },
  far: { rest: -0.75, push: 0.045 },
  bend: -0.38,
} as const;
const STANDING_FOOT = 12;
/** An arm of a person on foot, and how much of a stride it swings along. */
const HANGING_ARM = { x: 14, height: 29, swing: 0.5, bend: -0.1 };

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

type WorkingArmsOptions = Readonly<{
  mobility: Input["participantMobility"];
  x: number;
  y: number;
  rear: ServicePlace;
  stride: number;
}>;

/** Both arms, the near one first, while neither of them points. */
function _getWorkingArms({
  mobility,
  x,
  y,
  rear,
  stride,
}: WorkingArmsOptions): [ParticipantArmPose, ParticipantArmPose] {
  if (mobility === "walking") {
    return [1, -1].map((side) => {
      const hand = {
        x: x + side * (HANGING_ARM.x + HANGING_ARM.swing * stride),
        y: y - HANGING_ARM.height,
      };
      return { hand, bend: HANGING_ARM.bend };
    }) as [ParticipantArmPose, ParticipantArmPose];
  }
  return [RIM_HOLDS.near, RIM_HOLDS.far].map(({ rest, push }) => {
    const angle = rest + push * stride;
    const hand = {
      x: rear.x + Math.sin(angle) * WHEELS.rear.radius,
      y: rear.y - Math.cos(angle) * WHEELS.rear.radius,
    };
    return { hand, bend: RIM_HOLDS.bend };
  }) as [ParticipantArmPose, ParticipantArmPose];
}

/** An arm that points at the middle of a door. */
function _getPointingArm({
  shoulder,
  chosen: { x, door },
}: Readonly<{
  shoulder: ServicePlace;
  chosen: ServiceAccessLayout["chosen"];
}>): ParticipantArmPose {
  const aim = {
    x: x - shoulder.x,
    y: (door.top + door.threshold) / 2 - shoulder.y,
  };
  const share = POINTING_ARM.reach / Math.hypot(aim.x, aim.y);
  return {
    hand: { x: shoulder.x + share * aim.x, y: shoulder.y + share * aim.y },
    bend: POINTING_ARM.bend,
  };
}

/** An arm on its way from one pose at 0 to another one at 1. */
function _getArmBetween({
  from,
  to,
  progress,
}: Readonly<{
  from: ParticipantArmPose;
  to: ParticipantArmPose;
  progress: number;
}>): ParticipantArmPose {
  return {
    hand: {
      x: Motion.mix({ t: progress, from: from.hand.x, to: to.hand.x }),
      y: Motion.mix({ t: progress, from: from.hand.y, to: to.hand.y }),
    },
    bend: Motion.mix({ t: progress, from: from.bend, to: to.bend }),
  };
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
  const [workingArm, farArm] = _getWorkingArms({
    ...{ mobility, x, y, stride },
    rear: wheels.rear,
  });
  const feet = [-1, 1].map((side) => {
    const footX = x + side * (STANDING_FOOT + stride);
    return { x: footX, y: getServiceFloorYFromX({ x: footX, floor }) };
  }) as [ServicePlace, ServicePlace];
  return {
    x,
    y,
    shoulder,
    farArm,
    wheels,
    feet,
    nearArm: _getArmBetween({
      from: workingArm,
      to: _getPointingArm({ shoulder, chosen }),
      progress: pointing,
    }),
  };
}
