import { HANDOVER_UNIT_HALF_STROKE } from "../RecipientConfirmedHandoverTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type {
  HandoverFramePose,
  HandoverThemeMetrics,
} from "../RecipientConfirmedHandoverTextGeometry";

type Point = Readonly<{ x: number; y: number }>;

const SVG_MITER_LIMIT = 4;

function _getSegmentBox(
  from: Point,
  to: Point,
  halfStroke: number,
  roundCap: boolean,
): StockObstacleBox {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    const pad = roundCap ? halfStroke : 0;
    return {
      xMin: from.x - pad,
      xMax: from.x + pad,
      yMin: from.y - pad,
      yMax: from.y + pad,
    };
  }
  const padX = roundCap ? halfStroke : (halfStroke * Math.abs(deltaY)) / length;
  const padY = roundCap ? halfStroke : (halfStroke * Math.abs(deltaX)) / length;
  return {
    xMin: Math.min(from.x, to.x) - padX,
    xMax: Math.max(from.x, to.x) + padX,
    yMin: Math.min(from.y, to.y) - padY,
    yMax: Math.max(from.y, to.y) + padY,
  };
}

function _getMiterCornerBox(
  previous: Point,
  vertex: Point,
  nextPoint: Point,
  halfStroke: number,
): StockObstacleBox | undefined {
  const inDx = previous.x - vertex.x;
  const inDy = previous.y - vertex.y;
  const outDx = nextPoint.x - vertex.x;
  const outDy = nextPoint.y - vertex.y;
  const inLength = Math.hypot(inDx, inDy);
  const outLength = Math.hypot(outDx, outDy);
  if (inLength === 0 || outLength === 0) {
    return undefined;
  }
  const unitInX = inDx / inLength;
  const unitInY = inDy / inLength;
  const unitOutX = outDx / outLength;
  const unitOutY = outDy / outLength;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (
    bisectorLength <= 0 ||
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT
  ) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  const tipX = vertex.x + (bisectorX / bisectorLength) * miterDistance;
  const tipY = vertex.y + (bisectorY / bisectorLength) * miterDistance;
  return {
    xMin: Math.min(vertex.x - halfStroke, tipX),
    xMax: Math.max(vertex.x + halfStroke, tipX),
    yMin: Math.min(vertex.y - halfStroke, tipY),
    yMax: Math.max(vertex.y + halfStroke, tipY),
  };
}

function _getPersonGlyphBox(
  x: number,
  y: number,
  size: number,
  personStrokeHalf: number,
  isWorker: boolean,
): StockObstacleBox {
  const scale = size / 48;
  const maxLocalX = isWorker ? 19 : 10;
  return {
    xMin: x + (-10 - personStrokeHalf) * scale,
    xMax: x + (maxLocalX + personStrokeHalf) * scale,
    yMin: y + (-21 - personStrokeHalf) * scale,
    yMax: y + (25 + personStrokeHalf) * scale,
  };
}

function _getStaticFurnitureBoxes(
  input: Readonly<Input>,
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf, personStrokeHalf } = metrics;
  const shelves = input.contents.map((_content, index) => {
    const shelfY = 210 + index * 80;
    return {
      xMin: 190,
      xMax: 335,
      yMin: shelfY - emphasisHalf,
      yMax: shelfY + emphasisHalf,
    };
  });
  return [
    _getPersonGlyphBox(368, 95, 36, personStrokeHalf, true),
    {
      xMin: 353 - HANDOVER_UNIT_HALF_STROKE,
      xMax: 493 + HANDOVER_UNIT_HALF_STROKE,
      yMin: 165 - HANDOVER_UNIT_HALF_STROKE,
      yMax: 465 + HANDOVER_UNIT_HALF_STROKE,
    },
    {
      xMin: 520 - defaultHalf,
      xMax: 678 + defaultHalf,
      yMin: 165 - defaultHalf,
      yMax: 475 + defaultHalf,
    },
    {
      xMin: 704 - HANDOVER_UNIT_HALF_STROKE,
      xMax: 930 + HANDOVER_UNIT_HALF_STROKE,
      yMin: 90 - HANDOVER_UNIT_HALF_STROKE,
      yMax: 557 + HANDOVER_UNIT_HALF_STROKE,
    },
    ...shelves,
  ];
}

function _getRecipientArmBoxes(
  pose: Readonly<HandoverFramePose>,
  armHalf: number,
): StockObstacleBox[] {
  const shoulder = { x: pose.recipientX, y: pose.recipientY };
  const elbow = { x: pose.recipientX - 12, y: pose.handY + 9 };
  const hand = { x: pose.handX, y: pose.handY };
  const miter = _getMiterCornerBox(shoulder, elbow, hand, armHalf);
  return [
    _getSegmentBox(shoulder, elbow, armHalf, true),
    _getSegmentBox(elbow, hand, armHalf, true),
    ...(miter ? [miter] : []),
    {
      xMin: hand.x - 3,
      xMax: hand.x + 3,
      yMin: hand.y - 3,
      yMax: hand.y + 3,
    },
  ];
}

/** Collects static furniture, worker, unit, and recipient boxes at one pose. */
export function getHandoverOutsideObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<HandoverFramePose>,
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  const { outlineHalf, armHalf, personStrokeHalf } = metrics;
  const unitBoxes = pose.units.map((unit) => {
    return {
      xMin: unit.x - 12 - outlineHalf,
      xMax: unit.x + 12 + outlineHalf,
      yMin: unit.y - 14 - outlineHalf,
      yMax: unit.y + 14 + outlineHalf,
    };
  });
  return [
    ..._getStaticFurnitureBoxes(input, metrics),
    ...unitBoxes,
    _getPersonGlyphBox(
      pose.recipientX,
      pose.recipientY,
      30,
      personStrokeHalf,
      false,
    ),
    ..._getRecipientArmBoxes(pose, armHalf),
  ];
}

/** Collects the receipt tick path obstacle when tick acknowledgement shows. */
export function getHandoverReceiptTickObstacles(
  input: Readonly<Input>,
  timeline: readonly HandoverFramePose[],
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  if (
    input.acknowledgementMark !== "tick" ||
    !timeline.some((pose) => {
      return pose.ackVisible;
    })
  ) {
    return [];
  }
  const { emphasisHalf } = metrics;
  const start = { x: 875, y: 542 };
  const corner = { x: 884, y: 550 };
  const end = { x: 901, y: 532 };
  const miter = _getMiterCornerBox(start, corner, end, emphasisHalf);
  return [
    _getSegmentBox(start, corner, emphasisHalf, false),
    _getSegmentBox(corner, end, emphasisHalf, false),
    ...(miter ? [miter] : []),
  ];
}
