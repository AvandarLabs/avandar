import {
  GRIEVANCE_UNIT_HALF_STROKE,
  type GrievanceFramePose,
  type GrievancePoint,
  type GrievanceThemeMetrics,
} from "../GrievanceRemedyRetestTextGeometry";
import { getGrievancePolylinePolygons } from "./getGrievancePolylinePolygons";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../GrievanceRemedyRetest.schema";

type GrievanceObstacleKind = "box" | "shape" | "plain";
type GrievanceBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: GrievanceObstacleKind;
  motion?: "reveal";
}>;
type GrievancePolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly GrievancePoint[];
  kind: GrievanceObstacleKind;
  motion?: "reveal";
}>;
type GrievanceCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: GrievanceObstacleKind;
  motion?: "reveal";
}>;

/** Exact 2D obstacle primitive with sketch and motion attribution tags. */
export type GrievanceObstacle =
  | GrievanceBoxObstacle
  | GrievancePolygonObstacle
  | GrievanceCircleObstacle;

const LAMP_FRAME_POINTS: readonly GrievancePoint[] = [
  { x: 495, y: 402 },
  { x: 495, y: 284 },
  { x: 540, y: 251 },
  { x: 570, y: 281 },
  { x: 520, y: 297 },
];
const LAMP_LIGHT_CONE_POINTS: readonly GrievancePoint[] = [
  { x: 522, y: 300 },
  { x: 440, y: 388 },
  { x: 610, y: 388 },
  { x: 565, y: 295 },
];

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _createBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  kind: GrievanceObstacleKind,
  motion?: "reveal",
): GrievanceObstacle {
  return { shape: "box", box: { xMin, xMax, yMin, yMax }, kind, motion };
}

function _createPolygons(
  polygons: ReadonlyArray<readonly GrievancePoint[]>,
  kind: GrievanceObstacleKind,
  motion?: "reveal",
): GrievanceObstacle[] {
  return polygons.map((points) => {
    return { shape: "polygon", points, kind, motion };
  });
}

function _createCircle(
  cx: number,
  cy: number,
  radius: number,
  kind: GrievanceObstacleKind,
  motion?: "reveal",
): GrievanceObstacle {
  return { shape: "circle", cx, cy, radius, kind, motion };
}

function _createSegment(
  start: GrievancePoint,
  end: GrievancePoint,
  halfStroke: number,
  roundCaps: boolean,
): GrievanceObstacle[] {
  const quads = getGrievancePolylinePolygons({
    points: [start, end],
    halfStroke,
  });
  const base = _createPolygons(quads, "shape", "reveal");
  if (!roundCaps) {
    return base;
  }
  return [
    ...base,
    _createCircle(start.x, start.y, halfStroke, "shape", "reveal"),
    _createCircle(end.x, end.y, halfStroke, "shape", "reveal"),
  ];
}

function _getPeopleObstacles(personHalf: number): GrievanceObstacle[] {
  const specs: ReadonlyArray<readonly [number, number]> = [
    [190, 210],
    [750, 779],
  ];
  return specs.map(([minX, maxX]) => {
    return _createBox(
      minX - personHalf,
      maxX + personHalf,
      289 - personHalf,
      335 + personHalf,
      "plain",
    );
  });
}

function _getLampObstacles(
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  const strokes = getGrievancePolylinePolygons({
    points: LAMP_FRAME_POINTS,
    halfStroke: metrics.handHalf,
    closed: true,
  });
  const unit = GRIEVANCE_UNIT_HALF_STROKE;
  const cone: GrievanceObstacle[] =
    pose.functioning > 0
      ? [
          {
            shape: "polygon",
            points: LAMP_LIGHT_CONE_POINTS,
            kind: "plain",
            motion: "reveal",
          },
        ]
      : [];
  return [
    { shape: "polygon", points: LAMP_FRAME_POINTS, kind: "shape" },
    ..._createPolygons(strokes, "shape"),
    _createBox(
      425,
      565,
      404 - metrics.handHalf,
      404 + metrics.handHalf,
      "shape",
    ),
    _createBox(550 - unit, 574 + unit, 318 - unit, 342 + unit, "box"),
    ...cone,
  ];
}

function _getObjectObstacles(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  if (input.object.kind === "desk-lamp") {
    return _getLampObstacles(pose, metrics);
  }
  const half = metrics.emphasisHalf;
  const doorX = _mix(pose.functioning, 490, 574);
  const doorPoints: readonly GrievancePoint[] = [
    { x: 406, y: 237 },
    { x: doorX, y: _mix(pose.functioning, 260, 237) },
    { x: doorX, y: _mix(pose.functioning, 430, 403) },
    { x: 406, y: 403 },
  ];
  const motion =
    input.testResults.after === "functioning" ? "reveal" : undefined;
  const doorStroke = getGrievancePolylinePolygons({
    points: doorPoints,
    halfStroke: half,
    closed: true,
  });
  return [
    _createBox(400 - half, 580 + half, 230 - half, 410 + half, "box"),
    { shape: "polygon", points: doorPoints, kind: "shape", motion },
    ..._createPolygons(doorStroke, "shape", motion),
  ];
}

function _getPartsAndHandleObstacles(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  const oldX = _mix(pose.replacement, 560, 615);
  const oldY = _mix(pose.replacement, 322, 410);
  const repX = _mix(pose.replacement, 730, 550);
  const repY = _mix(pose.replacement, 365, 321);
  const objectHandleDx = input.object.kind === "desk-lamp" ? 12 : 14;
  const objectHandleDy = _mix(pose.functioning, 12, 0) - pose.attempt;
  return [
    ..._createSegment(
      { x: oldX, y: oldY },
      { x: oldX - 10, y: oldY + 16 },
      metrics.oldPartHalf,
      false,
    ),
    ...(pose.replacementVisible
      ? [_createBox(repX, repX + 24, repY, repY + 18, "plain", "reveal")]
      : []),
    ..._createSegment(
      { x: 560, y: 330 },
      { x: 560 + objectHandleDx, y: 330 + objectHandleDy },
      metrics.heavyHalf,
      false,
    ),
  ];
}

function _getComplaintObstacles(
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  const complaintX = _mix(pose.complaint, 220, 320);
  const complaintY = _mix(pose.complaint, 325, 415);
  const complaintCircle = pose.isComplaintMounted
    ? [
        _createCircle(
          complaintX,
          complaintY,
          14 + metrics.emphasisHalf,
          "shape",
          "reveal",
        ),
      ]
    : [];
  const complaintHand = pose.isComplaintHandMounted
    ? _createSegment(
        { x: 200, y: 310 },
        { x: complaintX, y: complaintY },
        metrics.heavyHalf,
        false,
      )
    : [];
  return [...complaintCircle, ...complaintHand];
}

function _getActionObstacles(
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  const reach =
    pose.isInitialReach || pose.isRetestReach
      ? _createSegment(
          { x: 200, y: 310 },
          { x: _mix(pose.reach, 220, 560), y: _mix(pose.reach, 325, 330) },
          metrics.handHalf,
          true,
        )
      : [];
  const workerHand = pose.isWorkerHandMounted
    ? _createSegment(
        { x: 760, y: 310 },
        {
          x: _mix(pose.replacement, 742, 562),
          y: _mix(pose.replacement, 374, 330),
        },
        metrics.handHalf,
        true,
      )
    : [];
  return [...reach, ...workerHand, ..._getComplaintObstacles(pose, metrics)];
}

/** Collects every painted non-text obstacle primitive active at `pose`. */
export function getGrievanceObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): GrievanceObstacle[] {
  return [
    ..._getPeopleObstacles(metrics.personHalf),
    ..._getObjectObstacles(input, pose, metrics),
    ..._getPartsAndHandleObstacles(input, pose, metrics),
    ..._getActionObstacles(pose, metrics),
    _createCircle(59, 552, 10 + metrics.emphasisHalf, "shape"),
  ];
}
