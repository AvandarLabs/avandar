import {
  REUNION_UNIT_HALF_STROKE,
  type ReunionFramePose,
  type ReunionThemeMetrics,
} from "../VoluntaryFamilyReunionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";

type Point = Readonly<{ x: number; y: number }>;

const MITER_LIMIT = 4;

function _getSegmentButtBox(
  first: Point,
  second: Point,
  half: number,
): StockObstacleBox {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { xMin: first.x, xMax: first.x, yMin: first.y, yMax: first.y };
  }
  const offsetX = (Math.abs(dy) / length) * half;
  const offsetY = (Math.abs(dx) / length) * half;
  return {
    xMin: Math.min(first.x, second.x) - offsetX,
    xMax: Math.max(first.x, second.x) + offsetX,
    yMin: Math.min(first.y, second.y) - offsetY,
    yMax: Math.max(first.y, second.y) + offsetY,
  };
}

function _getMiterVertexBox(
  previous: Point,
  vertex: Point,
  next: Point,
  half: number,
): StockObstacleBox {
  const inLength = Math.hypot(previous.x - vertex.x, previous.y - vertex.y);
  const outLength = Math.hypot(next.x - vertex.x, next.y - vertex.y);
  if (inLength === 0 || outLength === 0) {
    return { xMin: vertex.x, xMax: vertex.x, yMin: vertex.y, yMax: vertex.y };
  }
  const unitInX = (previous.x - vertex.x) / inLength;
  const unitInY = (previous.y - vertex.y) / inLength;
  const unitOutX = (next.x - vertex.x) / outLength;
  const unitOutY = (next.y - vertex.y) / outLength;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > MITER_LIMIT) {
    return {
      xMin: vertex.x - half,
      xMax: vertex.x + half,
      yMin: vertex.y - half,
      yMax: vertex.y + half,
    };
  }
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const miterLength = half / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLength) * miterLength;
  const tipY = vertex.y + (bisectorY / bisectorLength) * miterLength;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _getRoundSegmentSliceForBand(
  first: Point,
  second: Point,
  half: number,
  band: Readonly<StockSlotLineBox>,
): StockObstacleBox | undefined {
  const minY = Math.min(first.y, second.y) - half;
  const maxY = Math.max(first.y, second.y) + half;
  if (maxY <= band.yMin || minY >= band.yMax) {
    return undefined;
  }
  const dy = second.y - first.y;
  const tLow =
    dy === 0
      ? 0
      : Math.min(
          1,
          Math.max(
            0,
            ((dy > 0 ? band.yMin - half : band.yMax + half) - first.y) / dy,
          ),
        );
  const tHigh =
    dy === 0
      ? 1
      : Math.min(
          1,
          Math.max(
            0,
            ((dy > 0 ? band.yMax + half : band.yMin - half) - first.y) / dy,
          ),
        );
  const xStart = first.x + (second.x - first.x) * tLow;
  const xEnd = first.x + (second.x - first.x) * tHigh;
  return {
    xMin: Math.min(xStart, xEnd) - half,
    xMax: Math.max(xStart, xEnd) + half,
    yMin: Math.max(minY, band.yMin),
    yMax: Math.min(maxY, band.yMax),
  };
}

function _getAcceptingHandBoxes(
  timeline: readonly ReunionFramePose[],
  groupIndex: number,
  startFrame: number,
  emphasisHalf: number,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  return timeline
    .filter((pose) => {
      return pose.frame >= startFrame;
    })
    .flatMap((pose) => {
      const lead = pose.members.find((member) => {
        return member.groupIndex === groupIndex && member.memberIndex === 0;
      });
      if (!lead || !lead.accepting) {
        return [];
      }
      const dot: StockObstacleBox = {
        xMin: lead.handX - 3,
        xMax: lead.handX + 3,
        yMin: lead.handY - 3,
        yMax: lead.handY + 3,
      };
      const armSlices = bands.flatMap((band) => {
        const slice = _getRoundSegmentSliceForBand(
          { x: lead.x, y: lead.y - 30 },
          { x: lead.handX, y: lead.handY },
          emphasisHalf,
          band,
        );
        return slice ? [slice] : [];
      });
      return [dot, ...armSlices];
    });
}

/**
 * Returns exact SVG checkmark obstacles (two butt-capped strokes plus the
 * miter vertex) and accepting-hand obstacles for one invitation card.
 */
export function getReunionCardObstacles(
  timeline: readonly ReunionFramePose[],
  groupIndex: number,
  includeAcceptanceMark: boolean,
  metrics: Readonly<ReunionThemeMetrics>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const cardX = groupIndex === 0 ? 60 : 680;
  const checkStart: Point = { x: cardX + 180, y: 282 };
  const checkVertex: Point = { x: cardX + 186, y: 288 };
  const checkEnd: Point = { x: cardX + 198, y: 271 };
  const checkBoxes: StockObstacleBox[] = includeAcceptanceMark
    ? [
        _getSegmentButtBox(checkStart, checkVertex, metrics.emphasisHalf),
        _getSegmentButtBox(checkVertex, checkEnd, metrics.emphasisHalf),
        _getMiterVertexBox(
          checkStart,
          checkVertex,
          checkEnd,
          metrics.emphasisHalf,
        ),
      ]
    : [];
  const startFrame = includeAcceptanceMark ? 36 + groupIndex * 18 : 0;
  return [
    ...checkBoxes,
    ..._getAcceptingHandBoxes(
      timeline,
      groupIndex,
      startFrame,
      metrics.emphasisHalf,
      bands,
    ),
  ];
}

/**
 * Returns meeting-place structure and outer invitation card boxes for slots
 * outside the invitation cards.
 */
export function getReunionOuterObstacles(
  numMembers: number,
  metrics: Readonly<ReunionThemeMetrics>,
): StockObstacleBox[] {
  const halfWidth = (numMembers - 1) * 45 + 35;
  const half = metrics.defaultHalf;
  const roofLeft: Point = { x: 470 - halfWidth, y: 340 };
  const roofPeak: Point = { x: 480, y: 310 };
  const roofRight: Point = { x: 490 + halfWidth, y: 340 };
  const cardHalf = REUNION_UNIT_HALF_STROKE;
  return [
    { xMin: 70, xMax: 890, yMin: 405 - half, yMax: 405 + half },
    {
      xMin: 480 - halfWidth - half,
      xMax: 480 - halfWidth + half,
      yMin: 340,
      yMax: 405,
    },
    {
      xMin: 480 + halfWidth - half,
      xMax: 480 + halfWidth + half,
      yMin: 340,
      yMax: 405,
    },
    _getSegmentButtBox(roofLeft, roofPeak, half),
    _getSegmentButtBox(roofPeak, roofRight, half),
    _getMiterVertexBox(roofLeft, roofPeak, roofRight, half),
    {
      xMin: 60 - cardHalf,
      xMax: 280 + cardHalf,
      yMin: 194 - cardHalf,
      yMax: 310 + cardHalf,
    },
    {
      xMin: 680 - cardHalf,
      xMax: 900 + cardHalf,
      yMin: 194 - cardHalf,
      yMax: 310 + cardHalf,
    },
  ];
}
