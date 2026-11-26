import { PracticeInteriorShared } from "../PracticeInterior/PracticeInteriorShared";
import {
  REHEARSAL_REFERENCE_LEARNER_X,
  REHEARSAL_UNIT_HALF_STROKE,
  type RehearsalFramePose,
  type RehearsalMotionKind,
  type RehearsalThemeMetrics,
} from "../SchoolTransitionRehearsalTextGeometry";
import type { Input } from "../SchoolTransitionRehearsal.schema";
import type {
  RehearsalObstacle,
  RehearsalPoint,
} from "./clearRehearsalObstacleBands";

type RehearsalObstacleOptions = {
  input: Readonly<Input>;
  timeline: readonly RehearsalFramePose[];
  metrics: Readonly<RehearsalThemeMetrics>;
};

const UNIT = REHEARSAL_UNIT_HALF_STROKE;

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _createBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  kind: "box" | "shape" | "static",
  motions: readonly RehearsalMotionKind[],
): RehearsalObstacle {
  return { shape: "box", box: { xMin, xMax, yMin, yMax }, kind, motions };
}

function _createSegmentObstacle(
  start: RehearsalPoint,
  end: RehearsalPoint,
  halfStroke: number,
  kind: "box" | "shape" | "static",
  motions: readonly RehearsalMotionKind[],
): RehearsalObstacle {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const distance = Math.hypot(deltaX, deltaY);
  if (distance <= 1e-9) {
    return _createBox(
      start.x - halfStroke,
      start.x + halfStroke,
      start.y - halfStroke,
      start.y + halfStroke,
      kind,
      motions,
    );
  }
  const offsetX = -(deltaY / distance) * halfStroke;
  const offsetY = (deltaX / distance) * halfStroke;
  return {
    shape: "polygon",
    points: [
      { x: start.x + offsetX, y: start.y + offsetY },
      { x: end.x + offsetX, y: end.y + offsetY },
      { x: end.x - offsetX, y: end.y - offsetY },
      { x: start.x - offsetX, y: start.y - offsetY },
    ],
    kind,
    motions,
  };
}

function _createPersonObstacle(
  x: number,
  personHalf: number,
  motions: readonly RehearsalMotionKind[],
): RehearsalObstacle {
  return _createBox(
    x - 10 - personHalf,
    x + 10 + personHalf,
    390 - 21 - personHalf,
    390 + 25 + personHalf,
    "static",
    motions,
  );
}

function _getStaticInteriorObstacles(): RehearsalObstacle[] {
  return [
    _createBox(48, 912, 410 - UNIT, 410 + UNIT, "shape", []),
    _createBox(48 - UNIT, 48 + UNIT, 200, 410 + UNIT, "shape", []),
    _createBox(912 - UNIT, 912 + UNIT, 200, 410 + UNIT, "shape", []),
    _createBox(345 - UNIT, 455 + UNIT, 235 - UNIT, 380 + UNIT, "box", []),
    _createBox(710 - UNIT, 830 + UNIT, 235 - UNIT, 410, "shape", []),
  ];
}

function _getSteppedGuideObstacles(
  startX: number,
  startY: number,
  elbowY: number,
  endX: number,
  motions: readonly RehearsalMotionKind[],
): RehearsalObstacle[] {
  return [
    _createBox(
      startX - UNIT,
      startX + UNIT,
      startY,
      elbowY + UNIT,
      "shape",
      motions,
    ),
    _createBox(
      Math.min(startX, endX) - UNIT,
      Math.max(startX, endX) + UNIT,
      elbowY - UNIT,
      elbowY + UNIT,
      "shape",
      motions,
    ),
    _createBox(endX - UNIT, endX + UNIT, elbowY - UNIT, 530, "shape", motions),
  ];
}

function _getGuideLineObstacles(
  pose: Readonly<RehearsalFramePose>,
  shiftX: number,
): RehearsalObstacle[] {
  const isMoving = pose.approach !== 0 || pose.finalStep !== 0;
  const motions: readonly RehearsalMotionKind[] = isMoving ? ["travel"] : [];
  return [
    ..._getSteppedGuideObstacles(
      pose.learnerX - shiftX,
      515,
      523,
      48 - shiftX,
      motions,
    ),
    ..._getSteppedGuideObstacles(
      pose.companionX - shiftX,
      417,
      526,
      515 - shiftX,
      motions,
    ),
  ];
}

function _getFootprintObstacles(
  showFootprints: boolean,
  finalStep: number,
): RehearsalObstacle[] {
  if (!showFootprints || finalStep <= 0) {
    return [];
  }
  return Array.from({ length: 7 }, (_unused, index): RehearsalObstacle => {
    const centerX = 410 + index * 45;
    const centerY = 420 + (index % 2) * 7;
    return _createBox(
      centerX - PracticeInteriorShared.FLOOR_MARK_RADIUS_X,
      centerX + PracticeInteriorShared.FLOOR_MARK_RADIUS_X,
      centerY - PracticeInteriorShared.FLOOR_MARK_RADIUS_Y,
      centerY + PracticeInteriorShared.FLOOR_MARK_RADIUS_Y,
      "static",
      ["travel"],
    );
  });
}

function _getLockerHandMotions(
  pose: Readonly<RehearsalFramePose>,
  isLearnerMoving: boolean,
): RehearsalMotionKind[] {
  return [
    ...(isLearnerMoving || (pose.touch !== 0 && pose.doorProgress !== 0)
      ? (["travel"] as const)
      : []),
    ...(pose.touchAttack !== 0 ? (["entrance"] as const) : []),
    ...(pose.touchRelease !== 0 ? (["exit"] as const) : []),
  ];
}

function _getStripObstacles(
  showPracticeStrip: boolean,
  learnerX: number,
  emphasisHalf: number,
  motions: readonly RehearsalMotionKind[],
): RehearsalObstacle[] {
  if (!showPracticeStrip) {
    return [];
  }
  return [
    _createSegmentObstacle(
      { x: learnerX - 8, y: 395 },
      { x: learnerX - 20, y: 430 },
      emphasisHalf,
      "shape",
      motions,
    ),
    _createBox(
      learnerX - 160 - UNIT,
      learnerX + 160 + UNIT,
      430 - UNIT,
      530 + UNIT,
      "box",
      motions,
    ),
  ];
}

function _getPeopleArmObstacles(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  metrics: Readonly<RehearsalThemeMetrics>,
  isMoving: boolean,
  travelMotions: readonly RehearsalMotionKind[],
): RehearsalObstacle[] {
  const isAlongside = input.finalStepSupport === "alongside";
  const supportEnd: RehearsalPoint = {
    x: pose.companionX + _mix(pose.finalStep, 20, isAlongside ? 40 : 12),
    y: _mix(pose.finalStep, 398, isAlongside ? 385 : 405),
  };
  const handEnd: RehearsalPoint = {
    x: _mix(pose.touch, pose.learnerX + 12, 345 + pose.doorWidth - 8),
    y: _mix(pose.touch, 402, 305),
  };
  return [
    _createSegmentObstacle(
      { x: pose.companionX, y: 390 },
      supportEnd,
      metrics.emphasisHalf,
      "shape",
      travelMotions,
    ),
    _createSegmentObstacle(
      { x: pose.learnerX, y: 390 },
      handEnd,
      metrics.emphasisHalf,
      "shape",
      _getLockerHandMotions(pose, isMoving),
    ),
  ];
}

function _getDynamicSceneObstacles(
  input: Readonly<Input>,
  pose: Readonly<RehearsalFramePose>,
  metrics: Readonly<RehearsalThemeMetrics>,
): RehearsalObstacle[] {
  const isMoving = pose.approach !== 0 || pose.finalStep !== 0;
  const travelMotions: readonly RehearsalMotionKind[] = isMoving
    ? ["travel"]
    : [];
  return [
    ..._getFootprintObstacles(input.showFootprints, pose.finalStep),
    _createPersonObstacle(pose.companionX, metrics.personHalf, travelMotions),
    _createPersonObstacle(pose.learnerX, metrics.personHalf, travelMotions),
    ..._getPeopleArmObstacles(input, pose, metrics, isMoving, travelMotions),
    ..._getStripObstacles(
      input.showPracticeStrip,
      pose.learnerX,
      metrics.emphasisHalf,
      travelMotions,
    ),
    ..._getGuideLineObstacles(pose, 0),
  ];
}

/**
 * Returns every static and frame-sampled obstacle for stationary labels in
 * `school-transition-rehearsal`.
 */
export function getRehearsalSceneObstacleBoxes({
  input,
  timeline,
  metrics,
}: Readonly<RehearsalObstacleOptions>): RehearsalObstacle[] {
  return [
    ..._getStaticInteriorObstacles(),
    ...timeline.flatMap((pose) => {
      return _getDynamicSceneObstacles(input, pose, metrics);
    }),
  ];
}

/**
 * Returns foreground guide-line obstacles shifted into reference
 * practice-strip coordinates across all 180 frames.
 */
export function getRehearsalStripForegroundObstacles(
  timeline: readonly RehearsalFramePose[],
): RehearsalObstacle[] {
  return timeline.flatMap((pose) => {
    const deltaX = pose.learnerX - REHEARSAL_REFERENCE_LEARNER_X;
    return _getGuideLineObstacles(pose, deltaX);
  });
}
