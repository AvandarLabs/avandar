import {
  REUNION_UNIT_HALF_STROKE,
  type ReunionFramePose,
  type ReunionMotionKind,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import { createReunionMiterJoinObstacle } from "./createReunionMiterJoinObstacle";
import { createReunionSegmentObstacles } from "./createReunionSegmentObstacles";
import { getReunionMemberBodyObstacles } from "./getReunionMemberBodyObstacles";
import type {
  ReunionObstacle,
  ReunionPoint,
} from "./clearReunionObstacleBands";

const NO_MOTION: readonly ReunionMotionKind[] = [];

function _getPoseKey(pose: Readonly<ReunionFramePose>): string {
  const memberPart = pose.members
    .map((member) => {
      return `${member.x.toFixed(2)},${member.stride.toFixed(2)},${member.handX.toFixed(2)},${member.handY.toFixed(2)},${member.accepting ? 1 : 0}`;
    })
    .join(";");
  return `${Math.abs(pose.travel) > 1e-9 ? 1 : 0}:${Math.abs(pose.greeting) > 1e-9 ? 1 : 0}:${pose.frame < 60 ? 1 : 0}|${memberPart}`;
}

function _getCheckmarkObstacles(
  cardX: number,
  emphasisHalf: number,
): ReunionObstacle[] {
  const start: ReunionPoint = { x: cardX + 180, y: 282 };
  const vertex: ReunionPoint = { x: cardX + 186, y: 288 };
  const end: ReunionPoint = { x: cardX + 198, y: 271 };
  return [
    ...createReunionSegmentObstacles({
      start,
      end: vertex,
      halfStroke: emphasisHalf,
      cap: "butt",
      kind: "shape",
      motions: NO_MOTION,
    }),
    ...createReunionSegmentObstacles({
      start: vertex,
      end,
      halfStroke: emphasisHalf,
      cap: "butt",
      kind: "shape",
      motions: NO_MOTION,
    }),
    ...createReunionMiterJoinObstacle({
      vertex,
      incomingDirection: { x: start.x - vertex.x, y: start.y - vertex.y },
      outgoingDirection: { x: end.x - vertex.x, y: end.y - vertex.y },
      halfStroke: emphasisHalf,
      kind: "shape",
      motions: NO_MOTION,
    }),
  ];
}

function _getDeduplicatedMemberObstacles(
  poses: readonly ReunionFramePose[],
  metrics: Readonly<ReunionThemeMetrics>,
): ReunionObstacle[] {
  const seenKeys = new Set<string>();
  return poses.flatMap((pose) => {
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    return pose.members.flatMap((member) => {
      return getReunionMemberBodyObstacles({
        pose,
        member,
        metrics,
        shiftX: 0,
        coMovesWithSlot: false,
        extraMotions: NO_MOTION,
      });
    });
  });
}

function _getRoofObstacles(halfWidth: number, half: number): ReunionObstacle[] {
  const roofLeft: ReunionPoint = { x: 470 - halfWidth, y: 340 };
  const roofPeak: ReunionPoint = { x: 480, y: 310 };
  const roofRight: ReunionPoint = { x: 490 + halfWidth, y: 340 };
  return [
    ...createReunionSegmentObstacles({
      start: roofLeft,
      end: roofPeak,
      halfStroke: half,
      cap: "butt",
      kind: "shape",
      motions: NO_MOTION,
    }),
    ...createReunionSegmentObstacles({
      start: roofPeak,
      end: roofRight,
      halfStroke: half,
      cap: "butt",
      kind: "shape",
      motions: NO_MOTION,
    }),
    ...createReunionMiterJoinObstacle({
      vertex: roofPeak,
      incomingDirection: {
        x: roofLeft.x - roofPeak.x,
        y: roofLeft.y - roofPeak.y,
      },
      outgoingDirection: {
        x: roofRight.x - roofPeak.x,
        y: roofRight.y - roofPeak.y,
      },
      halfStroke: half,
      kind: "shape",
      motions: NO_MOTION,
    }),
  ];
}

function _getCardBoxObstacles(): ReunionObstacle[] {
  const cardHalf = REUNION_UNIT_HALF_STROKE;
  return [60, 680].map((cardX) => {
    return {
      shape: "box" as const,
      box: {
        xMin: cardX - cardHalf,
        xMax: cardX + 220 + cardHalf,
        yMin: 194 - cardHalf,
        yMax: 310 + cardHalf,
      },
      kind: "box" as const,
      motions: NO_MOTION,
    };
  });
}

/**
 * Returns exact SVG checkmark obstacles (two butt-capped strokes plus miter
 * quad/bevel) and foreground member arm/hand obstacles for an invitation card.
 */
export function getReunionCardObstacles(
  timeline: readonly ReunionFramePose[],
  groupIndex: number,
  includeAcceptanceMark: boolean,
  metrics: Readonly<ReunionThemeMetrics>,
): ReunionObstacle[] {
  const cardX = groupIndex === 0 ? 60 : 680;
  const checkObstacles = includeAcceptanceMark
    ? _getCheckmarkObstacles(cardX, metrics.emphasisHalf)
    : [];
  const activePoses = includeAcceptanceMark
    ? timeline.filter((pose) => {
        return pose.accepted[groupIndex];
      })
    : timeline;
  return [
    ...checkObstacles,
    ..._getDeduplicatedMemberObstacles(activePoses, metrics),
  ];
}

/**
 * Returns static meeting-place structure (with exact roof peak miter) and
 * invitation card boxes for slots outside the invitation cards.
 */
export function getReunionStaticOuterObstacles(
  numMembers: number,
  metrics: Readonly<ReunionThemeMetrics>,
): ReunionObstacle[] {
  const halfWidth = (numMembers - 1) * 45 + 35;
  const half = metrics.defaultHalf;
  return [
    {
      shape: "box",
      box: { xMin: 70, xMax: 890, yMin: 405 - half, yMax: 405 + half },
      kind: "shape",
      motions: NO_MOTION,
    },
    {
      shape: "box",
      box: {
        xMin: 480 - halfWidth - half,
        xMax: 480 - halfWidth + half,
        yMin: 340,
        yMax: 405,
      },
      kind: "shape",
      motions: NO_MOTION,
    },
    {
      shape: "box",
      box: {
        xMin: 480 + halfWidth - half,
        xMax: 480 + halfWidth + half,
        yMin: 340,
        yMax: 405,
      },
      kind: "shape",
      motions: NO_MOTION,
    },
    ..._getRoofObstacles(halfWidth, half),
    ..._getCardBoxObstacles(),
  ];
}

/**
 * Returns static meeting-place, card, and deduplicated per-pose member body
 * obstacles for static outer slots (`meetingLabel`, group captions, scenario).
 */
export function getReunionOuterObstacles(
  timeline: readonly ReunionFramePose[],
  numMembers: number,
  metrics: Readonly<ReunionThemeMetrics>,
): ReunionObstacle[] {
  return [
    ...getReunionStaticOuterObstacles(numMembers, metrics),
    ..._getDeduplicatedMemberObstacles(timeline, metrics),
  ];
}
