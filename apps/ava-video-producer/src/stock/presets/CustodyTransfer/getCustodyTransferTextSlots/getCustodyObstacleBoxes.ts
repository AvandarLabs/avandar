import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CustodyTransfer.schema";
import type {
  CustodyFramePose,
  CustodyThemeMetrics,
} from "../CustodyTransferTextGeometry";

type Point2D = {
  x: number;
  y: number;
};

type SegmentBoxOptions = {
  start: Readonly<Point2D>;
  end: Readonly<Point2D>;
  halfStroke: number;
};

type MiterCornerOptions = {
  before: Readonly<Point2D>;
  vertex: Readonly<Point2D>;
  after: Readonly<Point2D>;
  halfStroke: number;
};

const SVG_MITER_LIMIT = 4;

function _getButtSegmentBox(
  options: Readonly<SegmentBoxOptions>,
): StockObstacleBox {
  const { start, end, halfStroke } = options;
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  const offsetX = length > 0 ? (Math.abs(deltaY) / length) * halfStroke : 0;
  const offsetY = length > 0 ? (Math.abs(deltaX) / length) * halfStroke : 0;
  return {
    xMin: Math.min(start.x, end.x) - offsetX,
    xMax: Math.max(start.x, end.x) + offsetX,
    yMin: Math.min(start.y, end.y) - offsetY,
    yMax: Math.max(start.y, end.y) + offsetY,
  };
}

function _getMiterCornerBox(
  options: Readonly<MiterCornerOptions>,
): StockObstacleBox | undefined {
  const { before, vertex, after, halfStroke } = options;
  const incomingX = before.x - vertex.x;
  const incomingY = before.y - vertex.y;
  const outgoingX = after.x - vertex.x;
  const outgoingY = after.y - vertex.y;
  const incomingLength = Math.hypot(incomingX, incomingY);
  const outgoingLength = Math.hypot(outgoingX, outgoingY);
  if (incomingLength === 0 || outgoingLength === 0) {
    return undefined;
  }
  const unitInX = incomingX / incomingLength;
  const unitInY = incomingY / incomingLength;
  const unitOutX = outgoingX / outgoingLength;
  const unitOutY = outgoingY / outgoingLength;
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
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _getKeyBoxes(keyHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 458 - keyHalf,
      xMax: 502 + keyHalf,
      yMin: 240 - keyHalf,
      yMax: 284 + keyHalf,
    },
    { xMin: 480 - keyHalf, xMax: 480 + keyHalf, yMin: 284, yMax: 376 },
    {
      xMin: 480,
      xMax: 498 + keyHalf,
      yMin: 352 - keyHalf,
      yMax: 366 + keyHalf,
    },
  ];
}

function _getObjectShapeBoxes(
  shape: Input["objectShape"],
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  if (shape === "key") {
    return _getKeyBoxes(metrics.supportHalf);
  }
  const half = metrics.objectHalf;
  const xMin = shape === "folio" ? 452 : 465;
  const xMax = shape === "folio" ? 508 : 495;
  return [
    {
      xMin: xMin - half,
      xMax: xMax + half,
      yMin: 240 - half,
      yMax: 376 + half,
    },
  ];
}

function _getSealBoxes(
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  const circleHalf = metrics.objectHalf;
  const checkHalf = metrics.emphasisHalf;
  const firstPoint = { x: 890, y: 230 };
  const middlePoint = { x: 897, y: 238 };
  const endPoint = { x: 912, y: 220 };
  const miter = _getMiterCornerBox({
    before: firstPoint,
    vertex: middlePoint,
    after: endPoint,
    halfStroke: checkHalf,
  });
  return [
    {
      xMin: 878 - circleHalf,
      xMax: 922 + circleHalf,
      yMin: 208 - circleHalf,
      yMax: 252 + circleHalf,
    },
    _getButtSegmentBox({
      start: firstPoint,
      end: middlePoint,
      halfStroke: checkHalf,
    }),
    _getButtSegmentBox({
      start: middlePoint,
      end: endPoint,
      halfStroke: checkHalf,
    }),
    ...(miter ? [miter] : []),
  ];
}

function _getSenderSupportBoxes(
  pose: Readonly<CustodyFramePose>,
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.senderSupportVisible) {
    return [];
  }
  const { bracketHalf, supportHalf } = metrics;
  return [
    {
      xMin: 180 - bracketHalf,
      xMax: 180 + bracketHalf,
      yMin: 260,
      yMax: 376 + bracketHalf,
    },
    {
      xMin: 180 - bracketHalf,
      xMax: 288,
      yMin: 376 - bracketHalf,
      yMax: 376 + bracketHalf,
    },
    {
      xMin: 240 - supportHalf,
      xMax: pose.senderSupportEndX + supportHalf,
      yMin: 376 - supportHalf,
      yMax: 376 + supportHalf,
    },
  ];
}

function _getRecipientSupportBoxes(
  pose: Readonly<CustodyFramePose>,
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.recipientSupportVisible) {
    return [];
  }
  const { bracketHalf, supportHalf } = metrics;
  return [
    {
      xMin: 880 - bracketHalf,
      xMax: 880 + bracketHalf,
      yMin: 260,
      yMax: 376 + bracketHalf,
    },
    {
      xMin: 720,
      xMax: 880 + bracketHalf,
      yMin: 376 - bracketHalf,
      yMax: 376 + bracketHalf,
    },
    {
      xMin: pose.recipientSupportStartX - supportHalf,
      xMax: 720 + supportHalf,
      yMin: 376 - supportHalf,
      yMax: 376 + supportHalf,
    },
  ];
}

function _getSupportBoxes(
  pose: Readonly<CustodyFramePose>,
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getSenderSupportBoxes(pose, metrics),
    ..._getRecipientSupportBoxes(pose, metrics),
  ];
}

/**
 * Returns every visible decorative shape bounding box in `custody-transfer`
 * for one frame pose, including exact strokes, caps, and checkmark miters.
 */
export function getCustodyObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<CustodyFramePose>,
  metrics: Readonly<CustodyThemeMetrics>,
): StockObstacleBox[] {
  const objectBoxes = pose.objectVisible
    ? _getObjectShapeBoxes(input.objectShape, metrics)
    : [];
  const sealBoxes = pose.sealVisible ? _getSealBoxes(metrics) : [];
  const markerBoxes: StockObstacleBox[] = input.showResponsibilityMarker
    ? [
        {
          xMin: pose.markerCenterX - 9,
          xMax: pose.markerCenterX + 9,
          yMin: 406,
          yMax: 424,
        },
      ]
    : [];
  return [
    ..._getSupportBoxes(pose, metrics),
    ...objectBoxes,
    ...sealBoxes,
    ...markerBoxes,
  ];
}
