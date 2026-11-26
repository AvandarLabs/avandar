import {
  WORKSHOP_UNIT_HALF_STROKE,
  type WorkshopRequestPose,
  type WorkshopThemeMetrics,
} from "../SharedWorkshopBookingTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

type Point = Readonly<{ x: number; y: number }>;

const MITER_LIMIT = 4;

/** Returns exact butt-capped bounding box of an arbitrary SVG line segment. */
export function getWorkshopSegmentBox(
  start: Point,
  end: Point,
  strokeHalf: number,
): StockObstacleBox {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return {
      xMin: start.x - strokeHalf,
      xMax: start.x + strokeHalf,
      yMin: start.y - strokeHalf,
      yMax: start.y + strokeHalf,
    };
  }
  const padX = (Math.abs(dy) / length) * strokeHalf;
  const padY = (Math.abs(dx) / length) * strokeHalf;
  return {
    xMin: Math.min(start.x, end.x) - padX,
    xMax: Math.max(start.x, end.x) + padX,
    yMin: Math.min(start.y, end.y) - padY,
    yMax: Math.max(start.y, end.y) + padY,
  };
}

/** Returns SVG miter-join bounding box at `vertex` (`strokeMiterlimit=4`). */
export function getWorkshopMiterCornerBox(
  vertex: Point,
  inVec: Point,
  outVec: Point,
  strokeHalf: number,
): StockObstacleBox {
  const inLen = Math.hypot(inVec.x, inVec.y);
  const outLen = Math.hypot(outVec.x, outVec.y);
  if (inLen === 0 || outLen === 0) {
    return {
      xMin: vertex.x - strokeHalf,
      xMax: vertex.x + strokeHalf,
      yMin: vertex.y - strokeHalf,
      yMax: vertex.y + strokeHalf,
    };
  }
  const sinHalfAngle =
    Math.hypot(
      inVec.x / inLen - outVec.x / outLen,
      inVec.y / inLen - outVec.y / outLen,
    ) / 2;
  const outset =
    sinHalfAngle <= 1e-12 || 1 / sinHalfAngle > MITER_LIMIT
      ? strokeHalf
      : strokeHalf / sinHalfAngle;
  return {
    xMin: vertex.x - outset,
    xMax: vertex.x + outset,
    yMin: vertex.y - outset,
    yMax: vertex.y + outset,
  };
}

/** Returns four hollow stroke-border boxes for an axis-aligned rectangle. */
export function getWorkshopRectBorderBoxes(
  x: number,
  y: number,
  width: number,
  height: number,
  strokeHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: x - strokeHalf,
      xMax: x + width + strokeHalf,
      yMin: y - strokeHalf,
      yMax: y + strokeHalf,
    },
    {
      xMin: x - strokeHalf,
      xMax: x + width + strokeHalf,
      yMin: y + height - strokeHalf,
      yMax: y + height + strokeHalf,
    },
    {
      xMin: x - strokeHalf,
      xMax: x + strokeHalf,
      yMin: y - strokeHalf,
      yMax: y + height + strokeHalf,
    },
    {
      xMin: x + width - strokeHalf,
      xMax: x + width + strokeHalf,
      yMin: y - strokeHalf,
      yMax: y + height + strokeHalf,
    },
  ];
}

/** Shifts obstacle boxes by `(-deltaX, -deltaY)` into a moving slot's frame. */
export function shiftWorkshopObstacles(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _getAgreementTabBoxes(
  pose: Readonly<WorkshopRequestPose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  if (!pose.hasBooking || pose.vertical <= 0) {
    return [];
  }
  const tabX = pose.x + pose.width - 25;
  const tabY = pose.y + 20;
  return [
    getWorkshopSegmentBox(
      { x: tabX, y: tabY },
      { x: tabX + 6, y: tabY + 6 },
      emphasisHalf,
    ),
    getWorkshopSegmentBox(
      { x: tabX + 6, y: tabY + 6 },
      { x: tabX + 17, y: tabY - 8 },
      emphasisHalf,
    ),
    getWorkshopMiterCornerBox(
      { x: tabX + 6, y: tabY + 6 },
      { x: 6, y: 6 },
      { x: 11, y: -14 },
      emphasisHalf,
    ),
  ];
}

/**
 * Returns one request's dynamic strip border, agreement tab, person glyph, arm,
 * and use-marker obstacles at a single frame pose.
 */
export function getWorkshopRequestPoseObstacles(
  pose: Readonly<WorkshopRequestPose>,
  metrics: Readonly<WorkshopThemeMetrics>,
  includeStripBorders: boolean,
): StockObstacleBox[] {
  const seated = pose.use === 1;
  return [
    ...(includeStripBorders
      ? getWorkshopRectBorderBoxes(
          pose.x,
          pose.y,
          pose.width,
          40,
          metrics.defaultHalf,
        )
      : []),
    ..._getAgreementTabBoxes(pose, metrics.emphasisHalf),
    {
      xMin: pose.personX - 10 - metrics.personHalf,
      xMax: pose.personX + (seated ? 12 : 10) + metrics.personHalf,
      yMin: pose.personY - 21 - metrics.personHalf,
      yMax: pose.personY + (seated ? 24 : 25) + metrics.personHalf,
    },
    getWorkshopSegmentBox(
      { x: pose.personX, y: pose.personY },
      { x: pose.handX, y: pose.handY },
      metrics.emphasisHalf,
    ),
    ...(seated
      ? [
          {
            xMin: pose.handX - 4,
            xMax: pose.handX + 4,
            yMin: pose.handY - 4,
            yMax: pose.handY + 4,
          },
        ]
      : []),
  ];
}

/** Unit stroke half-width re-exported for static obstacle builders. */
export const WORKSHOP_OBSTACLE_UNIT_HALF = WORKSHOP_UNIT_HALF_STROKE;
