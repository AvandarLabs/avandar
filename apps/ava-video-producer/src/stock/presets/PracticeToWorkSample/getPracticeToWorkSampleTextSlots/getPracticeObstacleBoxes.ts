import { PRACTICE_UNIT_HALF_STROKE } from "../PracticeToWorkSampleTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PracticeToWorkSample.schema";
import type {
  PracticeFramePose,
  PracticeThemeMetrics,
} from "../PracticeToWorkSampleTextGeometry";

type QuadraticCurve = Readonly<{
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}>;

function _evalQuad(p0: number, p1: number, p2: number, t: number): number {
  const oneMinus = 1 - t;
  return oneMinus * oneMinus * p0 + 2 * oneMinus * t * p1 + t * t * p2;
}

function _solveMonotonicQuadX(curve: QuadraticCurve, targetX: number): number {
  if (targetX <= curve.x0) {
    return 0;
  }
  if (targetX >= curve.x2) {
    return 1;
  }
  const a = curve.x0 - 2 * curve.x1 + curve.x2;
  const b = 2 * (curve.x1 - curve.x0);
  const c = curve.x0 - targetX;
  if (Math.abs(a) < 1e-12) {
    return Math.max(0, Math.min(1, -c / b));
  }
  const disc = Math.max(0, b * b - 4 * a * c);
  const root = (-b + Math.sqrt(disc)) / (2 * a);
  return Math.max(0, Math.min(1, root));
}

function _getWoodCurveClipBox(
  curve: QuadraticCurve,
  offsetX: number,
  offsetY: number,
  localXMin: number,
  localXMax: number,
): StockObstacleBox {
  const tStart = _solveMonotonicQuadX(curve, localXMin);
  const tEnd = _solveMonotonicQuadX(curve, localXMax);
  const yDenom = curve.y0 - 2 * curve.y1 + curve.y2;
  const tExtremum =
    Math.abs(yDenom) > 1e-12 ? (curve.y0 - curve.y1) / yDenom : -1;
  const samples = [
    tStart,
    tEnd,
    ...(tExtremum >= tStart && tExtremum <= tEnd ? [tExtremum] : []),
  ];
  const ys = samples.map((t) => {
    return _evalQuad(curve.y0, curve.y1, curve.y2, t);
  });
  return {
    xMin: offsetX + Math.max(curve.x0, localXMin),
    xMax: offsetX + Math.min(curve.x2, localXMax),
    yMin: offsetY + Math.min(...ys) - PRACTICE_UNIT_HALF_STROKE,
    yMax: offsetY + Math.max(...ys) + PRACTICE_UNIT_HALF_STROKE,
  };
}

function _getMeasuringToolBoxes(
  input: Readonly<Input>,
  pose: Readonly<PracticeFramePose>,
  metrics: Readonly<PracticeThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.isMeasuring) {
    return [];
  }
  const { origin, rulerY, pencilX, learnerX } = pose;
  const { emphasisHalf, heavyHalf } = metrics;
  const rulerWidth = input.task.value * 12 + 28;
  return [
    {
      xMin: origin - 14 - PRACTICE_UNIT_HALF_STROKE,
      xMax: origin - 14 + rulerWidth + PRACTICE_UNIT_HALF_STROKE,
      yMin: rulerY + 6 - PRACTICE_UNIT_HALF_STROKE,
      yMax: rulerY + 22 + PRACTICE_UNIT_HALF_STROKE,
    },
    {
      xMin: Math.min(learnerX - 8, origin - 10) - emphasisHalf,
      xMax: Math.max(learnerX - 8, origin - 10) + emphasisHalf,
      yMin: Math.min(235, rulerY + 12) - emphasisHalf,
      yMax: Math.max(235, rulerY + 12) + emphasisHalf,
    },
    {
      xMin: Math.min(learnerX + 8, pencilX + 5) - emphasisHalf,
      xMax: Math.max(learnerX + 8, pencilX + 5) + emphasisHalf,
      yMin: Math.min(235, rulerY - 14) - emphasisHalf,
      yMax: Math.max(235, rulerY - 14) + emphasisHalf,
    },
    {
      xMin: pencilX - heavyHalf,
      xMax: pencilX + 5 + heavyHalf,
      yMin: rulerY - 14 - heavyHalf,
      yMax: rulerY + heavyHalf,
    },
  ];
}

function _getBenchBoxes(
  pose: Readonly<PracticeFramePose>,
  metrics: Readonly<PracticeThemeMetrics>,
): StockObstacleBox[] {
  if (pose.transfer <= 0) {
    return [];
  }
  const { benchHalf, clampHalf } = metrics;
  return [
    {
      xMin: pose.benchX,
      xMax: pose.benchX + 260,
      yMin: 388 - benchHalf,
      yMax: 493,
    },
    {
      xMin: pose.benchX + 218,
      xMax: pose.benchX + 235 + clampHalf,
      yMin: 388 - 16,
      yMax: 388 + 16 + clampHalf,
    },
  ];
}

/** Collects learner, desk, bench, artifact, and tool boxes for one pose. */
export function getPracticeSceneObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<PracticeFramePose>,
  metrics: Readonly<PracticeThemeMetrics>,
): StockObstacleBox[] {
  const learnerScale = 44 / 48;
  const { defaultHalf, deskHalf, personStrokeHalf } = metrics;
  return [
    {
      xMin: pose.learnerX + (-10 - personStrokeHalf) * learnerScale,
      xMax: pose.learnerX + (10 + personStrokeHalf) * learnerScale,
      yMin: 235 + (-21 - personStrokeHalf) * learnerScale,
      yMax: 235 + (25 + personStrokeHalf) * learnerScale,
    },
    {
      xMin: pose.practiceX - 20,
      xMax: pose.practiceX + 240,
      yMin: pose.practiceY + 118 - deskHalf,
      yMax: pose.practiceY + 173,
    },
    ..._getBenchBoxes(pose, metrics),
    ..._getMeasuringToolBoxes(input, pose, metrics),
    ...(pose.practiceMounted
      ? [
          {
            xMin: pose.practiceX - defaultHalf,
            xMax: pose.practiceX + 220 + defaultHalf,
            yMin: pose.practiceY - defaultHalf,
            yMax: pose.practiceY + 116 + defaultHalf,
          },
        ]
      : []),
    ...(pose.transfer > 0
      ? [
          {
            xMin: 590 - defaultHalf,
            xMax: 810 + defaultHalf,
            yMin: 270 - defaultHalf,
            yMax: 386 + defaultHalf,
          },
        ]
      : []),
  ];
}

const WOOD_TOP_GRAIN: QuadraticCurve = {
  x0: 8,
  y0: 20,
  x1: 80,
  y1: 6,
  x2: 212,
  y2: 20,
};

const WOOD_BOTTOM_GRAIN: QuadraticCurve = {
  x0: 8,
  y0: 93,
  x1: 150,
  y1: 108,
  x2: 212,
  y2: 94,
};

function _getWoodGrainBoxes(
  offsetX: number,
  offsetY: number,
  localBandSpan: Readonly<{ xMin: number; xMax: number }>,
): StockObstacleBox[] {
  return [WOOD_TOP_GRAIN, WOOD_BOTTOM_GRAIN].map((curve) => {
    return _getWoodCurveClipBox(
      curve,
      offsetX,
      offsetY,
      localBandSpan.xMin,
      localBandSpan.xMax,
    );
  });
}

/** Collects marks, guides, textures, and active tool boxes inside a sample. */
export function getPracticeArtifactInnerObstacles(
  input: Readonly<Input>,
  pose: Readonly<PracticeFramePose>,
  metrics: Readonly<PracticeThemeMetrics>,
  isPractice: boolean,
  localBandSpan: Readonly<{ xMin: number; xMax: number }>,
): StockObstacleBox[] {
  const offsetX = isPractice ? pose.practiceX : 590;
  const offsetY = isPractice ? pose.practiceY : 270;
  const endX = offsetX + 30 + input.task.value * 12;
  const { emphasisHalf, defaultHalf, hairlineHalf } = metrics;
  return [
    {
      xMin: offsetX + 30 - defaultHalf,
      xMax: endX + defaultHalf,
      yMin: offsetY + 54,
      yMax: offsetY + Math.max(66, 60 + emphasisHalf),
    },
    ...(input.showAlignmentGuides
      ? [
          {
            xMin: offsetX + 30 - hairlineHalf,
            xMax: offsetX + 30 + hairlineHalf,
            yMin: offsetY + 24,
            yMax: offsetY + 75,
          },
          {
            xMin: endX - hairlineHalf,
            xMax: endX + hairlineHalf,
            yMin: offsetY + 24,
            yMax: offsetY + 75,
          },
        ]
      : []),
    ...(!isPractice && input.workpieces.material === "wood"
      ? _getWoodGrainBoxes(offsetX, offsetY, localBandSpan)
      : []),
    ...(pose.isMeasuring && pose.isApplication === !isPractice
      ? _getMeasuringToolBoxes(input, pose, metrics)
      : []),
  ];
}
