import {
  HABITAT_UNIT_HALF_STROKE,
  type HabitatFramePose,
  type HabitatPoint,
  type HabitatThemeMetrics,
} from "../HabitatCorridorReconnectionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../HabitatCorridorReconnection.schema";

type HabitatObstacleKind = "box" | "shape" | "plain";
type HabitatBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: HabitatObstacleKind;
  motion?: "travel";
}>;
type HabitatPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly HabitatPoint[];
  kind: HabitatObstacleKind;
  motion?: "travel";
}>;
type HabitatCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: HabitatObstacleKind;
  motion?: "travel";
}>;
type HabitatEllipseObstacle = Readonly<{
  shape: "ellipse";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  kind: HabitatObstacleKind;
  motion?: "travel";
}>;

/** Exact 2D obstacle primitive with sketch and travel-motion tags. */
export type HabitatObstacle =
  | HabitatBoxObstacle
  | HabitatPolygonObstacle
  | HabitatCircleObstacle
  | HabitatEllipseObstacle;

const PERSON_SCALE = 32 / 48;

function _createBox(
  box: StockObstacleBox,
  kind: HabitatObstacleKind,
  motion?: "travel",
): HabitatObstacle {
  return { shape: "box", box, kind, motion };
}

function _createSegmentQuad(
  start: HabitatPoint,
  end: HabitatPoint,
  halfStroke: number,
  kind: HabitatObstacleKind,
  motion?: "travel",
): HabitatObstacle[] {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 1e-9) {
    return [];
  }
  const offsetX = (-deltaY / length) * halfStroke;
  const offsetY = (deltaX / length) * halfStroke;
  return [
    {
      shape: "polygon",
      points: [
        { x: start.x + offsetX, y: start.y + offsetY },
        { x: end.x + offsetX, y: end.y + offsetY },
        { x: end.x - offsetX, y: end.y - offsetY },
        { x: start.x - offsetX, y: start.y - offsetY },
      ],
      kind,
      motion,
    },
  ];
}

function _getRoundJoinPolylineObstacles(
  points: readonly HabitatPoint[],
  halfStroke: number,
  kind: HabitatObstacleKind,
  motion?: "travel",
): HabitatObstacle[] {
  const segments = points.slice(1).flatMap((point, index) => {
    return _createSegmentQuad(points[index], point, halfStroke, kind, motion);
  });
  const joins: HabitatObstacle[] = points.slice(1, -1).map((vertex) => {
    return {
      shape: "circle",
      cx: vertex.x,
      cy: vertex.y,
      radius: halfStroke,
      kind,
      motion,
    };
  });
  return [...segments, ...joins];
}

function _getControlObstacles(
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): HabitatObstacle[] {
  const personBox = _createBox(
    {
      xMin: 439 - 10 * PERSON_SCALE - metrics.personHalf,
      xMax: 439 + 19 * PERSON_SCALE + metrics.personHalf,
      yMin: 101 - 21 * PERSON_SCALE - metrics.personHalf,
      yMax: 101 + 25 * PERSON_SCALE + metrics.personHalf,
    },
    "plain",
  );
  const unit = HABITAT_UNIT_HALF_STROKE;
  const controlBox = _createBox(
    { xMin: 472 - unit, xMax: 488 + unit, yMin: 95 - unit, yMax: 111 + unit },
    "box",
  );
  const handLine = _createSegmentQuad(
    { x: 445, y: 101 },
    { x: pose.handX, y: 103 },
    metrics.handHalf,
    "shape",
    "travel",
  );
  const handDot: HabitatObstacle = {
    shape: "circle",
    cx: pose.handX,
    cy: 103,
    radius: 3,
    kind: "plain",
    motion: "travel",
  };
  return [personBox, controlBox, ...handLine, handDot];
}

function _getPierObstacles(
  pose: Readonly<HabitatFramePose>,
  defaultHalf: number,
): HabitatObstacle[] {
  if (pose.laid <= 0) {
    return [];
  }
  const yMin = Math.min(pose.raisedY + 18, 325);
  const yMax = Math.max(pose.raisedY + 18, 325);
  return [440, 520].map((pierX) => {
    return _createBox(
      { xMin: pierX - defaultHalf, xMax: pierX + defaultHalf, yMin, yMax },
      "shape",
      "travel",
    );
  });
}

function _getRouteObstacles(
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): HabitatObstacle[] {
  const points: readonly HabitatPoint[] = [
    { x: 240, y: 300 },
    { x: 410, y: 300 },
    { x: 440, y: pose.raisedY },
    { x: 520, y: pose.raisedY },
    { x: 550, y: 300 },
    { x: 720, y: 300 },
  ];
  const clearance =
    pose.crossing > 0
      ? _getRoundJoinPolylineObstacles(
          points,
          metrics.clearanceHalf,
          "shape",
          "travel",
        )
      : [];
  const corridor =
    pose.laid > 0
      ? _getRoundJoinPolylineObstacles(
          points,
          metrics.corridorHalf,
          "shape",
          "travel",
        )
      : [];
  return [
    ...clearance,
    ...corridor,
    ..._getPierObstacles(pose, metrics.defaultHalf),
  ];
}

function _getPlanStaticObstacles(): HabitatObstacle[] {
  const half = HABITAT_UNIT_HALF_STROKE;
  return [
    _createBox({ xMin: 462, xMax: 498, yMin: 225, yMax: 370 }, "plain"),
    _createBox(
      { xMin: 480 - half, xMax: 480 + half, yMin: 225, yMax: 370 },
      "shape",
    ),
    {
      shape: "ellipse",
      cx: 155,
      cy: 300,
      rx: 100 + half,
      ry: 62 + half,
      kind: "shape",
    },
    {
      shape: "ellipse",
      cx: 805,
      cy: 300,
      rx: 100 + half,
      ry: 62 + half,
      kind: "shape",
    },
  ];
}

/** Collects every painted non-text obstacle primitive active at `pose`. */
export function getHabitatObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<HabitatFramePose>,
  metrics: Readonly<HabitatThemeMetrics>,
): HabitatObstacle[] {
  const traversal: HabitatObstacle[] = pose.traversalMounted
    ? [
        {
          shape: "circle",
          cx: pose.markerX,
          cy: pose.markerY,
          radius: 6 + metrics.defaultHalf,
          kind: "shape",
          motion: "travel",
        },
      ]
    : [];
  const landBands: HabitatObstacle[] = input.showLandBalance
    ? [
        _createBox({ xMin: 32, xMax: 928, yMin: 456, yMax: 468 }, "plain"),
        _createBox({ xMin: 32, xMax: 928, yMin: 480, yMax: 492 }, "plain"),
      ]
    : [];
  return [
    ..._getControlObstacles(pose, metrics),
    ..._getPlanStaticObstacles(),
    ..._getRouteObstacles(pose, metrics),
    ...traversal,
    ...landBands,
  ];
}
