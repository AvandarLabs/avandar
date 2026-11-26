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

function _getOuterCorner(
  vertex: Point,
  unitEdge: Point,
  unitBisector: Point,
  halfStroke: number,
): Point {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getBoxFromPoints(points: readonly Point[]): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

function _getUnitVector(origin: Point, target: Point): Point | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 0
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getMiterCornerBox(
  previous: Point,
  vertex: Point,
  nextPoint: Point,
  halfStroke: number,
): StockObstacleBox | undefined {
  const unitIn = _getUnitVector(vertex, previous);
  const unitOut = _getUnitVector(vertex, nextPoint);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-12 || sinHalfAngle <= 0) {
    return undefined;
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalfAngle > SVG_MITER_LIMIT) {
    return _getBoxFromPoints([vertex, firstCorner, secondCorner]);
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return _getBoxFromPoints([
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterDistance,
      y: vertex.y + unitBisector.y * miterDistance,
    },
    secondCorner,
  ]);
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
