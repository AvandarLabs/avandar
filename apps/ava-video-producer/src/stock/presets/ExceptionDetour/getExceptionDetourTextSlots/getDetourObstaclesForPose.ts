import { cubicPoint } from "../../../graphics-common/cubicPoint";
import {
  DETOUR_UNIT_HALF_STROKE,
  type DetourFramePose,
  type DetourThemeMetrics,
} from "../ExceptionDetourTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ExceptionDetour.schema";

type DetourObstacleOptions = {
  input: Readonly<Input>;
  pose: Readonly<DetourFramePose>;
  metrics: Readonly<DetourThemeMetrics>;
  includeOutcomeCard: boolean;
};

const CURVE_SEGMENT_INDICES = Array.from({ length: 16 }, (_unused, index) => {
  return index;
});

function _getCubicNormalExtents(
  targetY: number,
  parameter: number,
  halfStroke: number,
): { offsetX: number; offsetY: number } {
  const inverse = 1 - parameter;
  const derivativeX =
    3 *
    (140 * inverse * inverse -
      40 * inverse * parameter +
      130 * parameter * parameter);
  const derivativeY = 6 * inverse * parameter * (targetY - 300);
  const length = Math.hypot(derivativeX, derivativeY);
  return {
    offsetX: length > 0 ? (Math.abs(derivativeY) / length) * halfStroke : 0,
    offsetY: length > 0 ? (Math.abs(derivativeX) / length) * halfStroke : 0,
  };
}

function _getDetourCurveBoxes(
  targetY: number,
  halfStroke: number,
): StockObstacleBox[] {
  const points = Array.from({ length: 17 }, (_unused, step) => {
    return cubicPoint({
      a: { x: 420, y: 300 },
      b: { x: 560, y: 300 },
      c: { x: 540, y: targetY },
      d: { x: 670, y: targetY },
      t: step / 16,
    });
  });
  return CURVE_SEGMENT_INDICES.map((index) => {
    const startPoint = points[index];
    const endPoint = points[index + 1];
    const startNormal = _getCubicNormalExtents(targetY, index / 16, halfStroke);
    const endNormal = _getCubicNormalExtents(
      targetY,
      (index + 1) / 16,
      halfStroke,
    );
    const padX = Math.max(startNormal.offsetX, endNormal.offsetX);
    const padY = Math.max(startNormal.offsetY, endNormal.offsetY);
    return {
      xMin: Math.min(startPoint.x, endPoint.x) - padX,
      xMax: Math.max(startPoint.x, endPoint.x) + padX,
      yMin: Math.min(startPoint.y, endPoint.y) - padY,
      yMax: Math.max(startPoint.y, endPoint.y) + padY,
    };
  });
}

function _getSideLatchBox(
  degrees: number,
  heavyHalf: number,
): StockObstacleBox {
  const radians = (degrees * Math.PI) / 180;
  const endX = 420 + 42 * Math.cos(radians);
  const endY = 300 + 42 * Math.sin(radians);
  const offsetX = Math.abs(Math.sin(radians)) * heavyHalf;
  const offsetY = Math.abs(Math.cos(radians)) * heavyHalf;
  return {
    xMin: Math.min(420, endX) - offsetX,
    xMax: Math.max(420, endX) + offsetX,
    yMin: Math.min(300, endY) - offsetY,
    yMax: Math.max(300, endY) + offsetY,
  };
}

function _getRuleGateBoxes(
  input: Readonly<Input>,
  pose: Readonly<DetourFramePose>,
  metrics: Readonly<DetourThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.ruleVisible) {
    return [];
  }
  const emphasisHalf = metrics.emphasisHalf;
  const baseBoxes: StockObstacleBox[] = [
    {
      xMin: 100,
      xMax: 880,
      yMin: 300 - emphasisHalf,
      yMax: 300 + emphasisHalf,
    },
    {
      xMin: 420 - emphasisHalf,
      xMax: 420 + emphasisHalf,
      yMin: 250,
      yMax: 350,
    },
    _getSideLatchBox(pose.latchDegrees, metrics.heavyHalf),
  ];
  return input.showStandardReference
    ? [...baseBoxes, { xMin: 858, xMax: 872, yMin: 293, yMax: 307 }]
    : baseBoxes;
}

function _getResolvedBracketBoxes(targetY: number): StockObstacleBox[] {
  const half = DETOUR_UNIT_HALF_STROKE;
  const topY = targetY - 36;
  const bottomY = targetY + 78;
  return [
    { xMin: 80 - half, xMax: 92, yMin: topY - half, yMax: topY + half },
    {
      xMin: 80 - half,
      xMax: 80 + half,
      yMin: topY - half,
      yMax: bottomY + half,
    },
    { xMin: 80 - half, xMax: 92, yMin: bottomY - half, yMax: bottomY + half },
    { xMin: 922, xMax: 934 + half, yMin: topY - half, yMax: topY + half },
    {
      xMin: 934 - half,
      xMax: 934 + half,
      yMin: topY - half,
      yMax: bottomY + half,
    },
    { xMin: 922, xMax: 934 + half, yMin: bottomY - half, yMax: bottomY + half },
    { xMin: 80 - half, xMax: 80 + half, yMin: 516, yMax: 578 + half },
    { xMin: 80 - half, xMax: 934 + half, yMin: 578 - half, yMax: 578 + half },
    { xMin: 934 - half, xMax: 934 + half, yMin: 516, yMax: 578 + half },
  ];
}

function _getCaseCapBracketBoxes(): StockObstacleBox[] {
  const half = DETOUR_UNIT_HALF_STROKE;
  return [
    { xMin: 120 - half, xMax: 120 + half, yMin: 500 - half, yMax: 510 },
    { xMin: 120 - half, xMax: 840 + half, yMin: 500 - half, yMax: 500 + half },
    { xMin: 840 - half, xMax: 840 + half, yMin: 500 - half, yMax: 510 },
  ];
}

/**
 * Returns every visible decorative shape box for one `exception-detour` frame
 * pose, including the cubic detour envelope, rotated latch, and brackets.
 */
export function getDetourObstaclesForPose(
  options: Readonly<DetourObstacleOptions>,
): StockObstacleBox[] {
  const { input, pose, metrics, includeOutcomeCard } = options;
  const targetY = input.detourSide === "above" ? 180 : 420;
  const curveBoxes =
    pose.routeVisible && pose.routeDrawProgress > 0
      ? _getDetourCurveBoxes(targetY, metrics.emphasisHalf)
      : [];
  const outcomeCardBoxes: StockObstacleBox[] =
    pose.routeVisible && includeOutcomeCard
      ? [
          {
            xMin: 690 - DETOUR_UNIT_HALF_STROKE,
            xMax: 910 + DETOUR_UNIT_HALF_STROKE,
            yMin: targetY - 46 - DETOUR_UNIT_HALF_STROKE,
            yMax: targetY + 66 + DETOUR_UNIT_HALF_STROKE,
          },
        ]
      : [];
  const resolvedBoxes =
    pose.routeVisible && pose.resolvedVisible
      ? _getResolvedBracketBoxes(targetY)
      : [];
  const caseBoxes: StockObstacleBox[] = pose.caseVisible
    ? [
        {
          xMin: pose.caseX - 8,
          xMax: pose.caseX + 8,
          yMin: pose.caseY - 8,
          yMax: pose.caseY + 8,
        },
        ...(pose.resolvedVisible ? _getCaseCapBracketBoxes() : []),
      ]
    : [];
  return [
    ..._getRuleGateBoxes(input, pose, metrics),
    ...curveBoxes,
    ...outcomeCardBoxes,
    ...resolvedBoxes,
    ...caseBoxes,
  ];
}
