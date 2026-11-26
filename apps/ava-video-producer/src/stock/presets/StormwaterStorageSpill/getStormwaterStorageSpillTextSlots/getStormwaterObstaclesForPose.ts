import {
  getStormwaterFlowObstacleBoxes,
  type StormwaterOwnedObstacle,
} from "./getStormwaterFlowObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../StormwaterStorageSpill.schema";
import type {
  StormwaterFramePose,
  StormwaterThemeMetrics,
  StormwaterVolumes,
} from "../StormwaterStorageSpillTextGeometry";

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

type StormwaterObstacleOptions = {
  input: Readonly<Input>;
  volumes: Readonly<StormwaterVolumes>;
  pose: Readonly<StormwaterFramePose>;
  metrics: Readonly<StormwaterThemeMetrics>;
};

const SVG_MITER_LIMIT = 4;
const PERSON_SCALE = 42 / 48;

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

function _getBasinWallBoxes(
  lip: number,
  emphasisHalf: number,
  unitHalf: number,
): StockObstacleBox[] {
  return [
    {
      xMin: 40,
      xMax: 340 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 230 + emphasisHalf,
    },
    {
      xMin: 340 - emphasisHalf,
      xMax: 340 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 340 - emphasisHalf,
      xMax: 620 + emphasisHalf,
      yMin: 380 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 620 - emphasisHalf,
      xMax: 620 + emphasisHalf,
      yMin: 230 - emphasisHalf,
      yMax: 380 + emphasisHalf,
    },
    {
      xMin: 620 - emphasisHalf,
      xMax: 920,
      yMin: 230 - emphasisHalf,
      yMax: 230 + emphasisHalf,
    },
    { xMin: 330, xMax: 630, yMin: lip - unitHalf, yMax: lip + unitHalf },
  ];
}

function _getBasinBoxes(
  volumes: Readonly<StormwaterVolumes>,
  pose: Readonly<StormwaterFramePose>,
  metrics: Readonly<StormwaterThemeMetrics>,
): StockObstacleBox[] {
  const { emphasisHalf, inflowHalf, unitHalf } = metrics;
  const water: StockObstacleBox[] =
    pose.detentionHeight > 0
      ? [{ xMin: 340, xMax: 620, yMin: 380 - pose.detentionHeight, yMax: 380 }]
      : [];
  const inflow: StockObstacleBox[] = pose.inflowVisible
    ? [{ xMin: 480 - inflowHalf, xMax: 480 + inflowHalf, yMin: 135, yMax: 225 }]
    : [];
  return [
    ..._getBasinWallBoxes(volumes.lip, emphasisHalf, unitHalf),
    ...water,
    ...inflow,
  ];
}

function _getOperatorBoxes(
  pose: Readonly<StormwaterFramePose>,
  metrics: Readonly<StormwaterThemeMetrics>,
): StockObstacleBox[] {
  const { emphasisHalf, heavyHalf, personHalf, unitHalf } = metrics;
  const shoulder = { x: 278, y: 186 };
  const elbow = { x: 302, y: 190 };
  const hand = { x: 330, y: pose.handleY };
  const miter = _getMiterCornerBox({
    before: shoulder,
    vertex: elbow,
    after: hand,
    halfStroke: emphasisHalf,
  });
  return [
    {
      xMin: 270 - 10 * PERSON_SCALE - personHalf,
      xMax: 270 + 19 * PERSON_SCALE + personHalf,
      yMin: 185 - 21 * PERSON_SCALE - personHalf,
      yMax: 185 + 25 * PERSON_SCALE + personHalf,
    },
    _getButtSegmentBox({
      start: shoulder,
      end: elbow,
      halfStroke: emphasisHalf,
    }),
    _getButtSegmentBox({ start: elbow, end: hand, halfStroke: emphasisHalf }),
    ...(miter ? [miter] : []),
    {
      xMin: 330 - heavyHalf,
      xMax: 330 + heavyHalf,
      yMin: Math.min(230, pose.handleY),
      yMax: Math.max(230, pose.handleY),
    },
    {
      xMin: 330 - 7 - unitHalf,
      xMax: 330 + 7 + unitHalf,
      yMin: pose.handleY - 7 - unitHalf,
      yMax: pose.handleY + 7 + unitHalf,
    },
  ];
}

/**
 * Returns every visible decorative shape bounding box in
 * `stormwater-storage-spill` for one frame pose, including basin walls,
 * operator geometry, flow paths, pools, and key badge circles.
 */
export function getStormwaterObstaclesForPose(
  options: Readonly<StormwaterObstacleOptions>,
): StormwaterOwnedObstacle[] {
  const { input, volumes, pose, metrics } = options;
  return [
    ..._getBasinBoxes(volumes, pose, metrics),
    ..._getOperatorBoxes(pose, metrics),
    ...getStormwaterFlowObstacleBoxes({
      overflowSide: input.overflowSide,
      volumes,
      pose,
      emphasisHalf: metrics.emphasisHalf,
    }),
  ];
}
