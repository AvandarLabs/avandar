import {
  GRIEVANCE_UNIT_HALF_STROKE,
  getGrievancePolygonBox,
  type GrievanceFramePose,
  type GrievanceThemeMetrics,
} from "../GrievanceRemedyRetestTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../GrievanceRemedyRetest.schema";

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getButtSegmentBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfStroke: number,
): StockObstacleBox {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { xMin: x1, xMax: x1, yMin: y1, yMax: y1 };
  }
  const normalX = (Math.abs(dy) / length) * halfStroke;
  const normalY = (Math.abs(dx) / length) * halfStroke;
  return {
    xMin: Math.min(x1, x2) - normalX,
    xMax: Math.max(x1, x2) + normalX,
    yMin: Math.min(y1, y2) - normalY,
    yMax: Math.max(y1, y2) + normalY,
  };
}

function _getRoundSegmentBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfStroke: number,
): StockObstacleBox {
  return {
    xMin: Math.min(x1, x2) - halfStroke,
    xMax: Math.max(x1, x2) + halfStroke,
    yMin: Math.min(y1, y2) - halfStroke,
    yMax: Math.max(y1, y2) + halfStroke,
  };
}

function _getPeopleBoxes(personHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 190 - personHalf,
      xMax: 210 + personHalf,
      yMin: 289 - personHalf,
      yMax: 335 + personHalf,
    },
    {
      xMin: 750 - personHalf,
      xMax: 779 + personHalf,
      yMin: 289 - personHalf,
      yMax: 335 + personHalf,
    },
  ];
}

function _getLampBoxes(
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): StockObstacleBox[] {
  const lampFrame = getGrievancePolygonBox(
    [
      { x: 495, y: 402 },
      { x: 495, y: 284 },
      { x: 540, y: 251 },
      { x: 570, y: 281 },
      { x: 520, y: 297 },
    ],
    metrics.handHalf,
  );
  const lampBase: StockObstacleBox = {
    xMin: 425,
    xMax: 565,
    yMin: 404 - metrics.handHalf,
    yMax: 404 + metrics.handHalf,
  };
  const lampSwitch: StockObstacleBox = {
    xMin: 550 - GRIEVANCE_UNIT_HALF_STROKE,
    xMax: 574 + GRIEVANCE_UNIT_HALF_STROKE,
    yMin: 318 - GRIEVANCE_UNIT_HALF_STROKE,
    yMax: 342 + GRIEVANCE_UNIT_HALF_STROKE,
  };
  const lightCone: StockObstacleBox[] =
    pose.functioning > 0
      ? [{ xMin: 440, xMax: 610, yMin: 295, yMax: 388 }]
      : [];
  return [lampFrame, lampBase, lampSwitch, ...lightCone];
}

function _getObjectBoxes(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): StockObstacleBox[] {
  if (input.object.kind === "desk-lamp") {
    return _getLampBoxes(pose, metrics);
  }
  const lockerBody: StockObstacleBox = {
    xMin: 400 - metrics.emphasisHalf,
    xMax: 580 + metrics.emphasisHalf,
    yMin: 230 - metrics.emphasisHalf,
    yMax: 410 + metrics.emphasisHalf,
  };
  const doorX = _mix(pose.functioning, 490, 574);
  const doorTopY = _mix(pose.functioning, 260, 237);
  const doorBottomY = _mix(pose.functioning, 430, 403);
  const lockerDoor = getGrievancePolygonBox(
    [
      { x: 406, y: 237 },
      { x: doorX, y: doorTopY },
      { x: doorX, y: doorBottomY },
      { x: 406, y: 403 },
    ],
    metrics.emphasisHalf,
  );
  return [lockerBody, lockerDoor];
}

function _getPartsAndHandleBoxes(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): StockObstacleBox[] {
  const oldX = _mix(pose.replacement, 560, 615);
  const oldY = _mix(pose.replacement, 322, 410);
  const oldPart = _getButtSegmentBox(
    oldX,
    oldY,
    oldX - 10,
    oldY + 16,
    metrics.oldPartHalf,
  );
  const replacementBox: StockObstacleBox[] = pose.replacementVisible
    ? [
        {
          xMin: _mix(pose.replacement, 730, 550),
          xMax: _mix(pose.replacement, 730, 550) + 24,
          yMin: _mix(pose.replacement, 365, 321),
          yMax: _mix(pose.replacement, 365, 321) + 18,
        },
      ]
    : [];
  const handleDx = input.object.kind === "desk-lamp" ? 12 : 14;
  const handleDy = _mix(pose.functioning, 12, 0) - pose.attempt;
  const handle = _getButtSegmentBox(
    560,
    330,
    560 + handleDx,
    330 + handleDy,
    metrics.heavyHalf,
  );
  return [oldPart, ...replacementBox, handle];
}

function _getActionBoxes(
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): StockObstacleBox[] {
  const reachBox: StockObstacleBox[] =
    pose.isInitialReach || pose.isRetestReach
      ? [
          _getRoundSegmentBox(
            200,
            310,
            _mix(pose.reach, 220, 560),
            _mix(pose.reach, 325, 330),
            metrics.handHalf,
          ),
        ]
      : [];
  const workerHandBox: StockObstacleBox[] = pose.isWorkerHandMounted
    ? [
        _getRoundSegmentBox(
          760,
          310,
          _mix(pose.replacement, 742, 562),
          _mix(pose.replacement, 374, 330),
          metrics.handHalf,
        ),
      ]
    : [];
  const complaintX = _mix(pose.complaint, 220, 320);
  const complaintY = _mix(pose.complaint, 325, 415);
  const complaintCircle: StockObstacleBox[] = pose.isComplaintMounted
    ? [
        {
          xMin: complaintX - 14 - metrics.emphasisHalf,
          xMax: complaintX + 14 + metrics.emphasisHalf,
          yMin: complaintY - 14 - metrics.emphasisHalf,
          yMax: complaintY + 14 + metrics.emphasisHalf,
        },
      ]
    : [];
  const complaintHand: StockObstacleBox[] = pose.isComplaintHandMounted
    ? [_getButtSegmentBox(200, 310, complaintX, complaintY, metrics.heavyHalf)]
    : [];
  return [...reachBox, ...workerHandBox, ...complaintCircle, ...complaintHand];
}

/** Collects every painted non-text obstacle box active at `pose`. */
export function getGrievanceObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<GrievanceFramePose>,
  metrics: Readonly<GrievanceThemeMetrics>,
): StockObstacleBox[] {
  const responseCircle: StockObstacleBox = {
    xMin: 49 - metrics.emphasisHalf,
    xMax: 69 + metrics.emphasisHalf,
    yMin: 542 - metrics.emphasisHalf,
    yMax: 562 + metrics.emphasisHalf,
  };
  return [
    ..._getPeopleBoxes(metrics.personHalf),
    ..._getObjectBoxes(input, pose, metrics),
    ..._getPartsAndHandleBoxes(input, pose, metrics),
    ..._getActionBoxes(pose, metrics),
    responseCircle,
  ];
}
