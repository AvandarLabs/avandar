import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createReadinessBounds,
  doReadinessIntervalsOverlap,
  getReadinessParticipantAnchor,
  getReadinessVerticalBands,
  type ReadinessFramePose,
  type ReadinessThemeMetrics,
} from "../ReadinessLatchTextGeometry";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReadinessLatch.schema";

/** Axis-aligned decorative obstacle box in authored viewBox coordinates. */
export type ReadinessObstacleBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

function _getParticipantObstacles(
  input: Readonly<Input>,
  index: number,
  metrics: ReadinessThemeMetrics,
): ReadinessObstacleBox[] {
  const participant = input.participants[index];
  const { horizontal, x, y } = getReadinessParticipantAnchor(input, index);
  const { pinHalf } = metrics;
  const track: ReadinessObstacleBox = horizontal
    ? { left: x, top: y, right: x + 350, bottom: y + 8 }
    : { left: x, top: y, right: x + 8, bottom: y + 100 };
  const pin: ReadinessObstacleBox = horizontal
    ? {
        left: 640 - pinHalf,
        top: y + 4 - pinHalf,
        right: (participant.ready ? 714 : 662) + pinHalf,
        bottom: y + 4 + pinHalf,
      }
    : {
        left: x - 18 - pinHalf,
        top: (participant.ready ? 350 : 400) - pinHalf,
        right: x + 26 + pinHalf,
        bottom: 400 + pinHalf,
      };
  return [track, pin];
}

function _getResultObstacle(
  poses: readonly ReadinessFramePose[],
  defaultHalf: number,
): ReadinessObstacleBox[] {
  const visiblePoses = poses.filter((pose) => {
    return pose.resultVisible;
  });
  if (visiblePoses.length === 0) {
    return [];
  }
  const centersX = visiblePoses.map((pose) => {
    return pose.centerX;
  });
  const centersY = visiblePoses.map((pose) => {
    return pose.centerY;
  });
  return [
    {
      left: Math.min(...centersX) - 124 - defaultHalf,
      top: Math.min(...centersY) - 32 - defaultHalf,
      right: Math.max(...centersX) + 124 + defaultHalf,
      bottom: Math.max(...centersY) + 32 + defaultHalf,
    },
  ];
}

/** Collects every track, pin, gate, and swept result obstacle box. */
export function getReadinessSceneObstacles(
  input: Readonly<Input>,
  poses: readonly ReadinessFramePose[],
  metrics: ReadinessThemeMetrics,
): ReadinessObstacleBox[] {
  const horizontal = input.orientation === "horizontal";
  const { defaultHalf, gateHalf } = metrics;
  const participantBoxes = input.participants.flatMap((_unused, index) => {
    return _getParticipantObstacles(input, index, metrics);
  });
  const gateExtent = Math.max(gateHalf, 4);
  const gateBox: ReadinessObstacleBox = horizontal
    ? {
        left: 650 - gateExtent,
        top: 110,
        right: 650 + gateExtent,
        bottom: 548,
      }
    : {
        left: 12,
        top: 400 - gateExtent,
        right: 930,
        bottom: 400 + gateExtent,
      };
  return [
    ...participantBoxes,
    gateBox,
    ..._getResultObstacle(poses, defaultHalf),
  ];
}

function _clampBandAgainstBox(
  updated: ReadinessObstacleBox,
  band: { xMin: number; xMax: number; yMin: number; yMax: number },
  box: ReadinessObstacleBox,
  slotCenterX: number,
  slotCenterY: number,
): ReadinessObstacleBox {
  const overlapsY = doReadinessIntervalsOverlap(
    band.yMin,
    band.yMax,
    box.top,
    box.bottom,
  );
  const overlapsX = doReadinessIntervalsOverlap(
    band.xMin,
    band.xMax,
    box.left,
    box.right,
  );
  const boxCenterX = (box.left + box.right) / 2;
  const boxCenterY = (box.top + box.bottom) / 2;
  if (overlapsY && slotCenterX > boxCenterX && band.xMax > box.left) {
    return { ...updated, left: Math.max(updated.left, box.right) };
  }
  if (overlapsY && slotCenterX < boxCenterX && band.xMin < box.right) {
    return { ...updated, right: Math.min(updated.right, box.left) };
  }
  if (overlapsX && slotCenterY < boxCenterY && band.yMax > box.top) {
    return { ...updated, bottom: Math.min(updated.bottom, box.top) };
  }
  if (overlapsX && slotCenterY > boxCenterY && band.yMin < box.bottom) {
    return { ...updated, top: Math.max(updated.top, box.bottom) };
  }
  if (overlapsX && overlapsY) {
    return { ...updated, right: Math.min(updated.right, box.left) };
  }
  return updated;
}

/** Clamps one ribbon text slot against every 2D scene obstacle box. */
export function getReadinessRibbonSlotBounds(
  slot: TextSlot,
  obstacles: readonly ReadinessObstacleBox[],
): StockTextRectangle {
  const bands = getReadinessVerticalBands(slot);
  const slotCenterX =
    slot.anchor === "middle" ? slot.x : slot.x + Math.min(slot.width, 120) / 2;
  const edges = obstacles.reduce<ReadinessObstacleBox>(
    (current, box) => {
      return bands.reduce((updated, band) => {
        return _clampBandAgainstBox(updated, band, box, slotCenterX, slot.y);
      }, current);
    },
    {
      left: 0,
      top: 0,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    },
  );
  return createReadinessBounds(edges);
}
