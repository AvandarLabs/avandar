import { PracticeInteriorShared } from "../PracticeInterior/PracticeInteriorShared";
import {
  REHEARSAL_REFERENCE_LEARNER_X,
  REHEARSAL_UNIT_HALF_STROKE,
  type RehearsalFramePose,
  type RehearsalThemeMetrics,
} from "../SchoolTransitionRehearsalTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SchoolTransitionRehearsal.schema";

type Point = Readonly<{ x: number; y: number }>;

type RehearsalObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly RehearsalFramePose[];
  metrics: Readonly<RehearsalThemeMetrics>;
};

const UNIT = REHEARSAL_UNIT_HALF_STROKE;

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getSegmentBox(
  start: Point,
  end: Point,
  strokeHalf: number,
): StockObstacleBox {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return {
      xMin: start.x - strokeHalf,
      xMax: start.x + strokeHalf,
      yMin: start.y - strokeHalf,
      yMax: start.y + strokeHalf,
    };
  }
  const padX = (Math.abs(dy) / length) * strokeHalf;
  const padY = (Math.abs(dx) / length) * strokeHalf;
  return {
    xMin: Math.min(start.x, end.x) - padX,
    xMax: Math.max(start.x, end.x) + padX,
    yMin: Math.min(start.y, end.y) - padY,
    yMax: Math.max(start.y, end.y) + padY,
  };
}

function _getPersonBox(x: number, personHalf: number): StockObstacleBox {
  return {
    xMin: x - 10 - personHalf,
    xMax: x + 10 + personHalf,
    yMin: 390 - 21 - personHalf,
    yMax: 390 + 25 + personHalf,
  };
}

function _getStaticInteriorBoxes(showFootprints: boolean): StockObstacleBox[] {
  const footprints: StockObstacleBox[] = showFootprints
    ? Array.from({ length: 7 }, (_unused, index) => {
        const cx = 410 + index * 45;
        const cy = 420 + (index % 2) * 7;
        return {
          xMin: cx - PracticeInteriorShared.FLOOR_MARK_RADIUS_X,
          xMax: cx + PracticeInteriorShared.FLOOR_MARK_RADIUS_X,
          yMin: cy - PracticeInteriorShared.FLOOR_MARK_RADIUS_Y,
          yMax: cy + PracticeInteriorShared.FLOOR_MARK_RADIUS_Y,
        };
      })
    : [];
  return [
    { xMin: 48, xMax: 912, yMin: 410 - UNIT, yMax: 410 + UNIT },
    { xMin: 48 - UNIT, xMax: 48 + UNIT, yMin: 200, yMax: 410 + UNIT },
    { xMin: 912 - UNIT, xMax: 912 + UNIT, yMin: 200, yMax: 410 + UNIT },
    { xMin: 345 - UNIT, xMax: 455 + UNIT, yMin: 235 - UNIT, yMax: 380 + UNIT },
    { xMin: 710 - UNIT, xMax: 830 + UNIT, yMin: 235 - UNIT, yMax: 410 },
    ...footprints,
  ];
}

function _getSteppedGuideBoxes(
  startX: number,
  startY: number,
  elbowY: number,
  endX: number,
): StockObstacleBox[] {
  return [
    {
      xMin: startX - UNIT,
      xMax: startX + UNIT,
      yMin: startY,
      yMax: elbowY + UNIT,
    },
    {
      xMin: Math.min(startX, endX) - UNIT,
      xMax: Math.max(startX, endX) + UNIT,
      yMin: elbowY - UNIT,
      yMax: elbowY + UNIT,
    },
    { xMin: endX - UNIT, xMax: endX + UNIT, yMin: elbowY - UNIT, yMax: 530 },
  ];
}

function _getGuideLineBoxes(
  pose: Readonly<RehearsalFramePose>,
  shiftX = 0,
): StockObstacleBox[] {
  return [
    ..._getSteppedGuideBoxes(pose.learnerX - shiftX, 515, 523, 48 - shiftX),
    ..._getSteppedGuideBoxes(pose.companionX - shiftX, 417, 526, 515 - shiftX),
  ];
}

function _getDynamicSceneBoxes(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  metrics: Readonly<RehearsalThemeMetrics>,
): StockObstacleBox[] {
  const supportX =
    pose.companionX +
    _mix(pose.finalStep, 20, input.finalStepSupport === "alongside" ? 40 : 12);
  const supportY = _mix(
    pose.finalStep,
    398,
    input.finalStepSupport === "alongside" ? 385 : 405,
  );
  const handEnd: Point = {
    x: _mix(pose.touch, pose.learnerX + 12, 345 + pose.doorWidth - 8),
    y: _mix(pose.touch, 402, 305),
  };
  return [
    _getPersonBox(pose.companionX, metrics.personHalf),
    _getPersonBox(pose.learnerX, metrics.personHalf),
    _getSegmentBox(
      { x: pose.companionX, y: 390 },
      { x: supportX, y: supportY },
      metrics.emphasisHalf,
    ),
    _getSegmentBox({ x: pose.learnerX, y: 390 }, handEnd, metrics.emphasisHalf),
    ...(input.showPracticeStrip
      ? [
          _getSegmentBox(
            { x: pose.learnerX - 8, y: 395 },
            { x: pose.learnerX - 20, y: 430 },
            metrics.emphasisHalf,
          ),
          {
            xMin: pose.learnerX - 160 - UNIT,
            xMax: pose.learnerX + 160 + UNIT,
            yMin: 430 - UNIT,
            yMax: 530 + UNIT,
          },
        ]
      : []),
    ..._getGuideLineBoxes(pose),
  ];
}

/**
 * Returns every static and frame-sampled obstacle box for stationary labels in
 * `school-transition-rehearsal`.
 */
export function getRehearsalSceneObstacleBoxes({
  input,
  timeline,
  metrics,
}: Readonly<RehearsalObstacleOptions>): StockObstacleBox[] {
  return [
    ..._getStaticInteriorBoxes(input.showFootprints),
    ...timeline.flatMap((pose) => {
      return _getDynamicSceneBoxes(input, pose, metrics);
    }),
  ];
}

/**
 * Returns foreground guide-line obstacle boxes shifted into reference
 * practice-strip coordinates across all 180 frames.
 */
export function getRehearsalStripForegroundObstacles(
  timeline: readonly RehearsalFramePose[],
): StockObstacleBox[] {
  return timeline.flatMap((pose) => {
    const deltaX = pose.learnerX - REHEARSAL_REFERENCE_LEARNER_X;
    return _getGuideLineBoxes(pose, deltaX);
  });
}
