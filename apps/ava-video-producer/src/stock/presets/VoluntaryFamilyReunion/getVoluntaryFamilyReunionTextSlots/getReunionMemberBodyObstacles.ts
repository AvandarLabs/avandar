import { createReunionMiterJoinObstacle } from "./createReunionMiterJoinObstacle";
import { createReunionSegmentObstacles } from "./createReunionSegmentObstacles";
import type {
  ReunionFramePose,
  ReunionMemberPose,
  ReunionMotionKind,
  ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import type {
  ReunionObstacle,
  ReunionPoint,
} from "./clearReunionObstacleBands";

const NO_MOTION: readonly ReunionMotionKind[] = [];
const TRAVEL_MOTION: readonly ReunionMotionKind[] = ["travel"];

/** Inputs for sampling one member's body, arm, and hand obstacles at a pose. */
export type ReunionMemberObstacleOptions = {
  pose: Readonly<ReunionFramePose>;
  member: Readonly<ReunionMemberPose>;
  metrics: Readonly<ReunionThemeMetrics>;
  shiftX: number;
  coMovesWithSlot: boolean;
  extraMotions: readonly ReunionMotionKind[];
};

function _mergeMotions(
  base: readonly ReunionMotionKind[],
  extra: readonly ReunionMotionKind[],
): readonly ReunionMotionKind[] {
  if (base.length === 0) {
    return extra;
  }
  return extra.length === 0 ? base : TRAVEL_MOTION;
}

function _getGreetingArmObstacles(
  shoulder: ReunionPoint,
  elbow: ReunionPoint,
  hand: ReunionPoint,
  halfStroke: number,
  motions: readonly ReunionMotionKind[],
): ReunionObstacle[] {
  return [
    ...createReunionSegmentObstacles({
      start: shoulder,
      end: elbow,
      halfStroke,
      cap: "round",
      kind: "shape",
      motions,
    }),
    ...createReunionSegmentObstacles({
      start: elbow,
      end: hand,
      halfStroke,
      cap: "round",
      kind: "shape",
      motions,
    }),
    ...createReunionMiterJoinObstacle({
      vertex: elbow,
      incomingDirection: { x: shoulder.x - elbow.x, y: shoulder.y - elbow.y },
      outgoingDirection: { x: hand.x - elbow.x, y: hand.y - elbow.y },
      halfStroke,
      kind: "shape",
      motions,
    }),
    {
      shape: "circle",
      centerX: hand.x,
      centerY: hand.y,
      radius: 3,
      kind: "static",
      motions,
    },
  ];
}

function _getSecondaryArmObstacles(
  options: Readonly<ReunionMemberObstacleOptions>,
  shoulder: ReunionPoint,
  baseTravel: readonly ReunionMotionKind[],
): ReunionObstacle[] {
  const { pose, member, metrics, shiftX, extraMotions } = options;
  const side = member.groupIndex === 0 ? 1 : -1;
  const memberX = member.x - shiftX;
  const secondArmMotions = _mergeMotions(
    Math.abs(pose.greeting) > 1e-9 ? TRAVEL_MOTION : baseTravel,
    extraMotions,
  );
  const holdingArm =
    member.memberIndex === 0 && pose.frame < 60
      ? createReunionSegmentObstacles({
          start: shoulder,
          end: { x: (member.groupIndex === 0 ? 120 : 740) - shiftX, y: 310 },
          halfStroke: metrics.emphasisHalf,
          cap: "butt",
          kind: "shape",
          motions: _mergeMotions(baseTravel, extraMotions),
        })
      : [];
  return [
    ...createReunionSegmentObstacles({
      start: shoulder,
      end: {
        x: memberX - side * 24 * pose.greeting,
        y: member.y - 22 - 10 * pose.greeting,
      },
      halfStroke: metrics.emphasisHalf,
      cap: "round",
      kind: "shape",
      motions: secondArmMotions,
    }),
    ...holdingArm,
  ];
}

function _getMemberArmObstacles(
  options: Readonly<ReunionMemberObstacleOptions>,
): ReunionObstacle[] {
  const { pose, member, metrics, shiftX, coMovesWithSlot, extraMotions } =
    options;
  const side = member.groupIndex === 0 ? 1 : -1;
  const memberX = member.x - shiftX;
  const baseTravel =
    !coMovesWithSlot && Math.abs(pose.travel) > 1e-9
      ? TRAVEL_MOTION
      : NO_MOTION;
  const handActive =
    (member.accepting && Math.abs(member.acceptProgress) > 1e-9) ||
    Math.abs(pose.greeting) > 1e-9;
  const armMotions = _mergeMotions(
    handActive ? TRAVEL_MOTION : baseTravel,
    extraMotions,
  );
  const shoulder: ReunionPoint = { x: memberX, y: member.y - 36 };
  const elbow: ReunionPoint = {
    x: memberX + side * 16 * pose.greeting,
    y: member.y - 30 - 12 * pose.greeting,
  };
  const hand: ReunionPoint = { x: member.handX - shiftX, y: member.handY };
  return [
    ..._getGreetingArmObstacles(
      shoulder,
      elbow,
      hand,
      metrics.emphasisHalf,
      armMotions,
    ),
    ..._getSecondaryArmObstacles(options, shoulder, baseTravel),
  ];
}

function _getMemberLegObstacles(
  memberX: number,
  memberY: number,
  stride: number,
  halfStroke: number,
  motions: readonly ReunionMotionKind[],
): ReunionObstacle[] {
  const hip: ReunionPoint = { x: memberX, y: memberY - 18 };
  return [
    ...createReunionSegmentObstacles({
      start: hip,
      end: { x: memberX - 12 - stride, y: memberY + 7 },
      halfStroke,
      cap: "round",
      kind: "shape",
      motions,
    }),
    ...createReunionSegmentObstacles({
      start: hip,
      end: { x: memberX + 12 + stride, y: memberY + 7 },
      halfStroke,
      cap: "round",
      kind: "shape",
      motions,
    }),
  ];
}

function _getMemberTorsoObstacles(
  memberX: number,
  memberY: number,
  halfStroke: number,
  motions: readonly ReunionMotionKind[],
): ReunionObstacle[] {
  return [
    {
      shape: "circle",
      centerX: memberX,
      centerY: memberY - 52,
      radius: 8 + halfStroke,
      kind: "shape",
      motions,
    },
    ...createReunionSegmentObstacles({
      start: { x: memberX, y: memberY - 42 },
      end: { x: memberX, y: memberY - 18 },
      halfStroke,
      cap: "round",
      kind: "shape",
      motions,
    }),
  ];
}

/** Returns all stroked body, facing, arm, and hand obstacles for one member. */
export function getReunionMemberBodyObstacles(
  options: Readonly<ReunionMemberObstacleOptions>,
): ReunionObstacle[] {
  const { pose, member, metrics, shiftX, coMovesWithSlot, extraMotions } =
    options;
  const side = member.groupIndex === 0 ? 1 : -1;
  const memberX = member.x - shiftX;
  const baseTravel =
    !coMovesWithSlot && Math.abs(pose.travel) > 1e-9
      ? TRAVEL_MOTION
      : NO_MOTION;
  const bodyMotions = _mergeMotions(baseTravel, extraMotions);
  const legMotions = _mergeMotions(
    Math.abs(member.stride) > 1e-9 ? TRAVEL_MOTION : baseTravel,
    extraMotions,
  );
  const facingMotions = _mergeMotions(
    Math.abs(pose.greeting) > 1e-9 ? TRAVEL_MOTION : baseTravel,
    extraMotions,
  );
  return [
    ..._getMemberTorsoObstacles(
      memberX,
      member.y,
      metrics.emphasisHalf,
      bodyMotions,
    ),
    ..._getMemberLegObstacles(
      memberX,
      member.y,
      member.stride,
      metrics.emphasisHalf,
      legMotions,
    ),
    ...createReunionSegmentObstacles({
      start: { x: memberX, y: member.y - 52 },
      end: { x: memberX + side * 9 * pose.greeting, y: member.y - 52 },
      halfStroke: metrics.defaultHalf,
      cap: "butt",
      kind: "shape",
      motions: facingMotions,
    }),
    ..._getMemberArmObstacles(options),
  ];
}
