import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_READING_ITEM,
  createReadingNeighbor,
  getReadingSlotDiagnostic,
} from "../SharedReadingCirclesTextGeometry";
import { shiftReadingObstacleBoxes } from "./readingShapeHelpers";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { ReadingBuildContext } from "./getReadingBookSlots";

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getReaderBadgeBounds(
  baseSlot: WrappedTextSlot,
  index: number,
  canonicalX: number,
  canonicalY: number,
  context: Readonly<ReadingBuildContext>,
): StockTextRectangle {
  const { timeline, bookObstaclesByPose, learnerObstaclesByPose } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  return timeline.reduce<StockTextRectangle>(
    (currentBounds, pose, poseIndex) => {
      const self = pose.learners[index];
      const deltaX = self.x - canonicalX;
      const deltaY = self.y - canonicalY;
      const poseCanvas: StockTextRectangle = {
        x: STOCK_TEXT_CANVAS.x - deltaX,
        y: STOCK_TEXT_CANVAS.y - deltaY,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      };
      const worldObstacles = [
        ...bookObstaclesByPose[poseIndex].flat(),
        ...learnerObstaclesByPose[poseIndex],
      ];
      const cleared = getBoundsClearedOfObstacles({
        bands,
        initial: CANVAS_EDGES,
        obstacles: shiftReadingObstacleBoxes(worldObstacles, deltaX, deltaY),
      });
      return getIntersectedStockBounds(
        currentBounds,
        getIntersectedStockBounds(cleared, poseCanvas),
      );
    },
    STOCK_TEXT_CANVAS,
  );
}

function _getLearnerBadgeSlot(
  context: Readonly<ReadingBuildContext>,
  index: number,
): WrappedTextSlot {
  const settled = context.timeline[179].learners[index];
  const baseSlot = getStockLabelSlot(
    context.theme,
    SHARED_READING_ITEM,
    ["learners", index, "badge"],
    String(index + 1),
    settled.x + 21,
    settled.y,
    20,
    12,
    1,
  );
  return {
    ...baseSlot,
    availableBounds: _getReaderBadgeBounds(
      baseSlot,
      index,
      settled.x,
      settled.y,
      context,
    ),
    ...getReadingSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createReadingNeighbor(
        `learners.${index}.seat`,
        "sketch.shape",
      ),
      motionKinds: ["travel", "entrance", "exit"],
      motionNeighbor: createReadingNeighbor(
        "learners.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getRosterDiagnostic(
  theme: ReadingBuildContext["theme"],
): ReturnType<typeof getReadingSlotDiagnostic> {
  return getReadingSlotDiagnostic({
    theme,
    shapeNeighbor: createReadingNeighbor("readingShelf", "sketch.shape"),
    motionKinds: ["travel", "entrance", "exit"],
    motionNeighbor: createReadingNeighbor(
      "learners.motion",
      "motion.travel.easing",
    ),
  });
}

function _clearRosterSlot(
  baseSlot: WrappedTextSlot,
  obstacles: readonly StockObstacleBox[],
  diagnostic: ReturnType<typeof getReadingSlotDiagnostic>,
): WrappedTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...diagnostic,
  };
}

function _getRosterSlots(
  context: Readonly<ReadingBuildContext>,
  index: number,
  rosterObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const learner = input.learners[index];
  const column = index % 4;
  const row = Math.floor(index / 4);
  const diagnostic = _getRosterDiagnostic(theme);
  const numberBase = getStockLabelSlot(
    theme,
    SHARED_READING_ITEM,
    ["learners", index, "number"],
    String(index + 1),
    36 + column * 230,
    125 + row * 45,
    20,
    12,
    1,
  );
  const labelBase = getStockLabelSlot(
    theme,
    SHARED_READING_ITEM,
    ["learners", index, "label"],
    learner.label,
    62 + column * 230,
    125 + row * 45,
    200,
    12,
    2,
  );
  return [
    _clearRosterSlot(numberBase, rosterObstacles, diagnostic),
    _clearRosterSlot(labelBase, rosterObstacles, diagnostic),
  ];
}

/** Declares moving reader number badges and fixed roster labels. */
export function getReadingLearnerSlots(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot[] {
  const rosterObstacles: StockObstacleBox[] = [
    ...context.shelfObstacles,
    ...context.learnerObstaclesByPose.flat(),
    ...context.bookObstaclesByPose.flat(2),
  ];
  return context.input.learners.flatMap((_learner, index) => {
    return [
      _getLearnerBadgeSlot(context, index),
      ..._getRosterSlots(context, index, rosterObstacles),
    ];
  });
}
