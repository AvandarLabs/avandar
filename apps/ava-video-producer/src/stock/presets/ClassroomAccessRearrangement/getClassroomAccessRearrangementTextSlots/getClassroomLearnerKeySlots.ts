import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  CLASSROOM_ACCESS_ITEM,
  createClassroomNeighbor,
  getClassroomSlotDiagnostic,
  type ClassroomFramePose,
  type ClassroomThemeMetrics,
} from "../ClassroomAccessRearrangementTextGeometry";
import { getClassroomObstaclesForPose } from "./getClassroomObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClassroomAccessRearrangement.schema";

/** Shared theme, timeline, and shape metrics for Classroom Access slots. */
export type ClassroomBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ClassroomFramePose[];
  metrics: Readonly<ClassroomThemeMetrics>;
};

function _shiftBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
  deltaY: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin - deltaY,
      yMax: box.yMax - deltaY,
    };
  });
}

function _shiftBands(
  bands: readonly StockSlotLineBox[],
  deltaX: number,
  deltaY: number,
): StockSlotLineBox[] {
  return bands.map((band) => {
    return {
      xMin: band.xMin + deltaX,
      xMax: band.xMax + deltaX,
      yMin: band.yMin + deltaY,
      yMax: band.yMax + deltaY,
    };
  });
}

function _getMovingCanvasContainer(
  timeline: readonly ClassroomFramePose[],
  index: number,
  baseX: number,
  baseY: number,
): StockTextRectangle {
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const point = pose.learners[index];
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - (point.x - baseX),
      y: STOCK_TEXT_CANVAS.y - (point.y - baseY),
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, STOCK_TEXT_CANVAS);
}

function _getKeyPoseObstacles(
  context: Readonly<ClassroomBuildContext>,
  index: number,
  allBaseBands: ReadonlyArray<readonly StockSlotLineBox[]>,
): StockObstacleBox[] {
  const { input, timeline, metrics } = context;
  const settledPose = timeline[timeline.length - 1];
  const baseOrigin = settledPose.learners[index];
  const bands = allBaseBands[index];
  return timeline.flatMap((pose) => {
    const origin = pose.learners[index];
    const deltaX = origin.x - baseOrigin.x;
    const deltaY = origin.y - baseOrigin.y;
    const globalBands = _shiftBands(bands, deltaX, deltaY);
    const otherKeyBoxes = allBaseBands.flatMap((otherBands, otherIndex) => {
      if (otherIndex === index) {
        return [];
      }
      const otherBase = settledPose.learners[otherIndex];
      const otherPose = pose.learners[otherIndex];
      return _shiftBands(
        otherBands,
        otherPose.x - otherBase.x,
        otherPose.y - otherBase.y,
      );
    });
    return _shiftBoxes(
      [
        ...getClassroomObstaclesForPose(input, pose, metrics, globalBands),
        ...otherKeyBoxes,
      ],
      deltaX,
      deltaY,
    );
  });
}

function _buildLearnerKeySlot(
  context: Readonly<ClassroomBuildContext>,
  index: number,
  allBaseSlots: readonly WrappedTextSlot[],
  allBaseBands: ReadonlyArray<readonly StockSlotLineBox[]>,
): WrappedTextSlot {
  const { theme, timeline } = context;
  const baseOrigin = timeline[timeline.length - 1].learners[index];
  const baseSlot = allBaseSlots[index];
  const container = _getMovingCanvasContainer(
    timeline,
    index,
    baseOrigin.x,
    baseOrigin.y,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: allBaseBands[index],
      initial: {
        left: container.x,
        top: container.y,
        right: container.x + container.width,
        bottom: container.y + container.height,
      },
      obstacles: _getKeyPoseObstacles(context, index, allBaseBands),
    }),
    ...getClassroomSlotDiagnostic({
      theme,
      boxNeighbor: createClassroomNeighbor("classroom.furniture", "sketch.box"),
      shapeNeighbor: createClassroomNeighbor(
        "classroom.shapes",
        "sketch.shape",
      ),
      includeTravelGuard: true,
      motionNeighbor: createClassroomNeighbor(
        "learners.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

/** Declares moving learner numeric key slots across every frame pose. */
export function getClassroomLearnerKeySlots(
  context: Readonly<ClassroomBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline } = context;
  const settled = timeline[timeline.length - 1];
  const baseSlots: WrappedTextSlot[] = input.learners.map((_learner, index) => {
    const origin = settled.learners[index];
    return {
      ...getStockLabelSlot(
        theme,
        CLASSROOM_ACCESS_ITEM,
        ["learners", index],
        String(index + 1),
        origin.x - 25,
        origin.y - 19,
        18,
        12,
        1,
      ),
      slotId: `learners.${index}.key`,
      breakLongWords: false,
    };
  });
  const baseBands = baseSlots.map((slot) => {
    return getStockSlotLineBounds(slot);
  });
  return baseSlots.map((_slot, index) => {
    return _buildLearnerKeySlot(context, index, baseSlots, baseBands);
  });
}
