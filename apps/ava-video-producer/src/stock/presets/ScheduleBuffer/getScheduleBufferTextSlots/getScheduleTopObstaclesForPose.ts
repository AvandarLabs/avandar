import { SCHEDULE_UNIT_HALF_STROKE } from "../ScheduleBufferTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ScheduleBuffer.schema";
import type {
  ScheduleFramePose,
  ScheduleThemeMetrics,
} from "../ScheduleBufferTextGeometry";

function _getStaticAxisAndPinBoxes(defaultHalf: number): StockObstacleBox[] {
  return [
    {
      xMin: 912,
      xMax: 928,
      yMin: 225 - defaultHalf,
      yMax: 225 + defaultHalf,
    },
    {
      xMin: 920 - defaultHalf,
      xMax: 920 + defaultHalf,
      yMin: 225,
      yMax: 388,
    },
    {
      xMin: 40 - defaultHalf,
      xMax: 40 + defaultHalf,
      yMin: 378,
      yMax: 388 + defaultHalf,
    },
    {
      xMin: 40 - defaultHalf,
      xMax: 920,
      yMin: 388 - defaultHalf,
      yMax: 388 + defaultHalf,
    },
  ];
}

function _getLeaderBoxes(
  targetX: number,
  slotIndex: number,
  slotWidth: number,
): StockObstacleBox[] {
  const bendY = 382 + slotIndex * 3;
  const endX = 40 + slotIndex * slotWidth + slotWidth / 2;
  const deltaX = endX - targetX;
  const deltaY = 414 - bendY;
  const length = Math.hypot(deltaX, deltaY);
  const halfX = (SCHEDULE_UNIT_HALF_STROKE * Math.abs(deltaY)) / length;
  const halfY = (SCHEDULE_UNIT_HALF_STROKE * Math.abs(deltaX)) / length;
  return [
    {
      xMin: targetX - SCHEDULE_UNIT_HALF_STROKE,
      xMax: targetX + SCHEDULE_UNIT_HALF_STROKE,
      yMin: 371,
      yMax: bendY + SCHEDULE_UNIT_HALF_STROKE,
    },
    {
      xMin: Math.min(targetX, endX) - halfX,
      xMax: Math.max(targetX, endX) + halfX,
      yMin: bendY - halfY,
      yMax: 414 + halfY,
    },
  ];
}

function _getCardBackdropBoxes(
  numSlots: number,
  slotWidth: number,
): StockObstacleBox[] {
  return Array.from({ length: numSlots }, (_unused, index) => {
    const slotX = 40 + index * slotWidth;
    return {
      xMin: slotX + 4,
      xMax: slotX + slotWidth - 4,
      yMin: 418,
      yMax: 573,
    };
  });
}

function _getTaskBoxes(
  pose: Readonly<ScheduleFramePose>,
  slotWidth: number,
): StockObstacleBox[] {
  return pose.tasks.flatMap((task, index) => {
    if (!pose.taskVisible[index]) {
      return [];
    }
    return [
      {
        xMin: task.x - SCHEDULE_UNIT_HALF_STROKE,
        xMax: task.x + task.width + SCHEDULE_UNIT_HALF_STROKE,
        yMin: 310 - SCHEDULE_UNIT_HALF_STROKE,
        yMax: 370 + SCHEDULE_UNIT_HALF_STROKE,
      },
      ..._getLeaderBoxes(task.x + task.width / 2, index, slotWidth),
    ];
  });
}

function _getInterruptionBoxes(
  pose: Readonly<ScheduleFramePose>,
  defaultHalf: number,
  slotIndex: number,
  slotWidth: number,
): StockObstacleBox[] {
  if (!pose.interruptionVisible) {
    return [];
  }
  return [
    {
      xMin: pose.delayX - defaultHalf,
      xMax: pose.delayX + pose.delayWidth + defaultHalf,
      yMin: pose.delayY - defaultHalf,
      yMax: pose.delayY + 60 + defaultHalf,
    },
    ..._getLeaderBoxes(pose.delayX + pose.delayWidth / 2, slotIndex, slotWidth),
  ];
}

/** Collects pin, axis, bar, leader, and card boxes for top backdrop slots. */
export function getScheduleTopObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<ScheduleFramePose>,
  metrics: Readonly<ScheduleThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.rootVisible) {
    return [];
  }
  const numSlots = input.tasks.length + 2;
  const slotWidth = 880 / numSlots;
  const { defaultHalf } = metrics;
  const reserveBox: StockObstacleBox = {
    xMin: pose.reserveX - SCHEDULE_UNIT_HALF_STROKE,
    xMax: pose.reserveX + pose.reserveWidth + SCHEDULE_UNIT_HALF_STROKE,
    yMin: 310 - SCHEDULE_UNIT_HALF_STROKE,
    yMax: 370 + SCHEDULE_UNIT_HALF_STROKE,
  };
  return [
    ..._getStaticAxisAndPinBoxes(defaultHalf),
    ..._getTaskBoxes(pose, slotWidth),
    reserveBox,
    ..._getLeaderBoxes(
      pose.reserveX + pose.reserveWidth / 2,
      input.tasks.length,
      slotWidth,
    ),
    ..._getInterruptionBoxes(
      pose,
      defaultHalf,
      input.tasks.length + 1,
      slotWidth,
    ),
    ..._getCardBackdropBoxes(numSlots, slotWidth),
  ];
}
