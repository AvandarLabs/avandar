import {
  HABITAT_UNIT_HALF_STROKE,
  type HabitatFramePose,
  type HabitatThemeMetrics,
} from "../HabitatCorridorReconnectionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../HabitatCorridorReconnection.schema";

type Point2D = Readonly<{ x: number; y: number }>;

const PERSON_SCALE = 32 / 48;

function _getButtSegmentBox(
  first: Point2D,
  second: Point2D,
  halfStroke: number,
): StockObstacleBox {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { xMin: first.x, xMax: first.x, yMin: first.y, yMax: first.y };
  }
  const normalX = (Math.abs(dy) / length) * halfStroke;
  const normalY = (Math.abs(dx) / length) * halfStroke;
  return {
    xMin: Math.min(first.x, second.x) - normalX,
    xMax: Math.max(first.x, second.x) + normalX,
    yMin: Math.min(first.y, second.y) - normalY,
    yMax: Math.max(first.y, second.y) + normalY,
  };
}

function _getRoundJoinPolylineBoxes(
  points: readonly Point2D[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(1).map((point, index) => {
    return _getButtSegmentBox(points[index], point, halfStroke);
  });
  const joins = points.slice(1, -1).map((vertex) => {
    return {
      xMin: vertex.x - halfStroke,
      xMax: vertex.x + halfStroke,
      yMin: vertex.y - halfStroke,
      yMax: vertex.y + halfStroke,
    };
  });
  return [...segments, ...joins];
}

function _getControlBoxes(
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): StockObstacleBox[] {
  const personBox: StockObstacleBox = {
    xMin: 439 - 10 * PERSON_SCALE - metrics.personHalf,
    xMax: 439 + 19 * PERSON_SCALE + metrics.personHalf,
    yMin: 101 - 21 * PERSON_SCALE - metrics.personHalf,
    yMax: 101 + 25 * PERSON_SCALE + metrics.personHalf,
  };
  const controlBox: StockObstacleBox = {
    xMin: 472 - HABITAT_UNIT_HALF_STROKE,
    xMax: 488 + HABITAT_UNIT_HALF_STROKE,
    yMin: 95 - HABITAT_UNIT_HALF_STROKE,
    yMax: 111 + HABITAT_UNIT_HALF_STROKE,
  };
  const handLine = _getButtSegmentBox(
    { x: 445, y: 101 },
    { x: pose.handX, y: 103 },
    metrics.handHalf,
  );
  const handDot: StockObstacleBox = {
    xMin: pose.handX - 3,
    xMax: pose.handX + 3,
    yMin: 100,
    yMax: 106,
  };
  return [personBox, controlBox, handLine, handDot];
}

function _getRouteBoxes(
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): StockObstacleBox[] {
  const points: Point2D[] = [
    { x: 240, y: 300 },
    { x: 410, y: 300 },
    { x: 440, y: pose.raisedY },
    { x: 520, y: pose.raisedY },
    { x: 550, y: 300 },
    { x: 720, y: 300 },
  ];
  const clearanceBoxes =
    pose.crossing > 0
      ? _getRoundJoinPolylineBoxes(points, metrics.clearanceHalf)
      : [];
  const corridorBoxes =
    pose.laid > 0
      ? _getRoundJoinPolylineBoxes(points, metrics.corridorHalf)
      : [];
  const pierTop = Math.min(pose.raisedY + 18, 325);
  const pierBottom = Math.max(pose.raisedY + 18, 325);
  const pierBoxes: StockObstacleBox[] =
    pose.laid > 0
      ? [
          {
            xMin: 440 - metrics.defaultHalf,
            xMax: 440 + metrics.defaultHalf,
            yMin: pierTop,
            yMax: pierBottom,
          },
          {
            xMin: 520 - metrics.defaultHalf,
            xMax: 520 + metrics.defaultHalf,
            yMin: pierTop,
            yMax: pierBottom,
          },
        ]
      : [];
  return [...clearanceBoxes, ...corridorBoxes, ...pierBoxes];
}

function _getPlanStaticBoxes(): StockObstacleBox[] {
  const half = HABITAT_UNIT_HALF_STROKE;
  return [
    { xMin: 462, xMax: 498, yMin: 225, yMax: 370 },
    { xMin: 480 - half, xMax: 480 + half, yMin: 225, yMax: 370 },
    { xMin: 55 - half, xMax: 255 + half, yMin: 238 - half, yMax: 362 + half },
    { xMin: 705 - half, xMax: 905 + half, yMin: 238 - half, yMax: 362 + half },
  ];
}

/** Collects every painted non-text obstacle box active at `pose`. */
export function getHabitatObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): StockObstacleBox[] {
  const traversalBox: StockObstacleBox[] = pose.traversalMounted
    ? [
        {
          xMin: pose.markerX - 6 - metrics.defaultHalf,
          xMax: pose.markerX + 6 + metrics.defaultHalf,
          yMin: pose.markerY - 6 - metrics.defaultHalf,
          yMax: pose.markerY + 6 + metrics.defaultHalf,
        },
      ]
    : [];
  const landBands: StockObstacleBox[] = input.showLandBalance
    ? [
        { xMin: 32, xMax: 928, yMin: 456, yMax: 468 },
        { xMin: 32, xMax: 928, yMin: 480, yMax: 492 },
      ]
    : [];
  return [
    ..._getControlBoxes(pose, metrics),
    ..._getPlanStaticBoxes(),
    ..._getRouteBoxes(pose, metrics),
    ...traversalBox,
    ...landBands,
  ];
}
