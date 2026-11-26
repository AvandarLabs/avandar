import {
  WORKSHOP_UNIT_HALF_STROKE,
  type WorkshopMotionKind,
  type WorkshopRequestPose,
  type WorkshopThemeMetrics,
} from "../SharedWorkshopBookingTextGeometry";
import { getWorkshopPolylinePolygons } from "./getWorkshopPolylinePolygons";
import type { WorkshopObstacle } from "./clearWorkshopObstacleBands";

/** Unit stroke half-width re-exported for static obstacle builders. */
export const WORKSHOP_OBSTACLE_UNIT_HALF = WORKSHOP_UNIT_HALF_STROKE;

function _createBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  kind: "box" | "shape" | "static",
  motions: readonly WorkshopMotionKind[],
): WorkshopObstacle {
  return { shape: "box", box: { xMin, xMax, yMin, yMax }, kind, motions };
}

/** Returns four hollow stroke-border obstacles for an axis-aligned rect. */
export function getWorkshopRectBorderObstacles(
  x: number,
  y: number,
  width: number,
  height: number,
  strokeHalf: number,
  kind: "box" | "shape" | "static",
  motions: readonly WorkshopMotionKind[],
): WorkshopObstacle[] {
  return [
    _createBox(
      x - strokeHalf,
      x + width + strokeHalf,
      y - strokeHalf,
      y + strokeHalf,
      kind,
      motions,
    ),
    _createBox(
      x - strokeHalf,
      x + width + strokeHalf,
      y + height - strokeHalf,
      y + height + strokeHalf,
      kind,
      motions,
    ),
    _createBox(
      x - strokeHalf,
      x + strokeHalf,
      y - strokeHalf,
      y + height + strokeHalf,
      kind,
      motions,
    ),
    _createBox(
      x + width - strokeHalf,
      x + width + strokeHalf,
      y - strokeHalf,
      y + height + strokeHalf,
      kind,
      motions,
    ),
  ];
}

function _getAgreementTabObstacles(
  pose: Readonly<WorkshopRequestPose>,
  emphasisHalf: number,
): WorkshopObstacle[] {
  if (!pose.hasBooking || pose.vertical <= 0) {
    return [];
  }
  const tabX = pose.x + pose.width - 25;
  const tabY = pose.y + 20;
  return getWorkshopPolylinePolygons({
    points: [
      { x: tabX, y: tabY },
      { x: tabX + 6, y: tabY + 6 },
      { x: tabX + 17, y: tabY - 8 },
    ],
    halfStroke: emphasisHalf,
    kind: "shape",
    motions: ["travel"],
  });
}

function _getHandMotions(
  pose: Readonly<WorkshopRequestPose>,
  isPersonMoving: boolean,
): WorkshopMotionKind[] {
  const motions: WorkshopMotionKind[] = [];
  if (isPersonMoving) {
    motions.push("travel");
  }
  if (pose.strokeForward !== 0) {
    motions.push("entrance");
  }
  if (pose.strokeBack !== 0) {
    motions.push("exit");
  }
  return motions;
}

function _getParticipantObstacles(
  pose: Readonly<WorkshopRequestPose>,
  metrics: Readonly<WorkshopThemeMetrics>,
  personMotions: readonly WorkshopMotionKind[],
  handMotions: readonly WorkshopMotionKind[],
): WorkshopObstacle[] {
  const isSeated = pose.use === 1;
  return [
    _createBox(
      pose.personX - 10 - metrics.personHalf,
      pose.personX + (isSeated ? 12 : 10) + metrics.personHalf,
      pose.personY - 21 - metrics.personHalf,
      pose.personY + (isSeated ? 24 : 25) + metrics.personHalf,
      "static",
      personMotions,
    ),
    ...getWorkshopPolylinePolygons({
      points: [
        { x: pose.personX, y: pose.personY },
        { x: pose.handX, y: pose.handY },
      ],
      halfStroke: metrics.emphasisHalf,
      kind: "shape",
      motions: handMotions,
    }),
    ...(isSeated
      ? [
          {
            shape: "circle" as const,
            centerX: pose.handX,
            centerY: pose.handY,
            radius: 4,
            kind: "static" as const,
            motions: handMotions,
          },
        ]
      : []),
  ];
}

/**
 * Returns one request's dynamic strip border, agreement tab, person glyph,
 * arm, and use-marker obstacles at a single frame pose.
 */
export function getWorkshopRequestPoseObstacles(
  pose: Readonly<WorkshopRequestPose>,
  metrics: Readonly<WorkshopThemeMetrics>,
  includeStripBorders: boolean,
): WorkshopObstacle[] {
  const isStripMoving = pose.horizontal !== 0 || pose.vertical !== 0;
  const isPersonMoving = isStripMoving || pose.use !== 0;
  const stripMotions: readonly WorkshopMotionKind[] = isStripMoving
    ? ["travel"]
    : [];
  const personMotions: readonly WorkshopMotionKind[] = isPersonMoving
    ? ["travel"]
    : [];
  return [
    ...(includeStripBorders
      ? getWorkshopRectBorderObstacles(
          pose.x,
          pose.y,
          pose.width,
          40,
          metrics.defaultHalf,
          "box",
          stripMotions,
        )
      : []),
    ..._getAgreementTabObstacles(pose, metrics.emphasisHalf),
    ..._getParticipantObstacles(
      pose,
      metrics,
      personMotions,
      _getHandMotions(pose, isPersonMoving),
    ),
  ];
}
