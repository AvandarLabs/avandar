import {
  getStrokeMiterJoinPolygon,
  getStrokeSegmentBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CustodyTransfer.schema";
import type {
  CustodyFramePose,
  CustodyThemeMetrics,
} from "../CustodyTransferTextGeometry";

function _getMiterTipBox(
  previousPoint: StrokePoint,
  vertexPoint: StrokePoint,
  nextPoint: StrokePoint,
  halfStroke: number,
): StockObstacleBox | undefined {
  const joinPolygon = getStrokeMiterJoinPolygon({
    previousPoint,
    vertexPoint,
    nextPoint,
    halfStroke,
    minimumLength: 0,
    minimumBisectorLength: 0,
    minimumSinHalfAngle: 0,
  });
  if (!joinPolygon || joinPolygon.length < 4) {
    return undefined;
  }
  const tipPoint = joinPolygon[2];
  return {
    xMin: Math.min(vertexPoint.x, tipPoint.x),
    xMax: Math.max(vertexPoint.x, tipPoint.x),
    yMin: Math.min(vertexPoint.y, tipPoint.y),
    yMax: Math.max(vertexPoint.y, tipPoint.y),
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
  const halfStroke = metrics.objectHalf;
  const xMin = shape === "folio" ? 452 : 465;
  const xMax = shape === "folio" ? 508 : 495;
  return [
    {
      xMin: xMin - halfStroke,
      xMax: xMax + halfStroke,
      yMin: 240 - halfStroke,
      yMax: 376 + halfStroke,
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
  const miterBox = _getMiterTipBox(
    firstPoint,
    middlePoint,
    endPoint,
    checkHalf,
  );
  return [
    {
      xMin: 878 - circleHalf,
      xMax: 922 + circleHalf,
      yMin: 208 - circleHalf,
      yMax: 252 + circleHalf,
    },
    getStrokeSegmentBox({
      startPoint: firstPoint,
      endPoint: middlePoint,
      halfStroke: checkHalf,
      minimumLength: 0,
    }),
    getStrokeSegmentBox({
      startPoint: middlePoint,
      endPoint: endPoint,
      halfStroke: checkHalf,
      minimumLength: 0,
    }),
    ...(miterBox ? [miterBox] : []),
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
