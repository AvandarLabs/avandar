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
import {
  getReadingBookObstacleBoxes,
  getReadingLearnerObstacleBoxes,
} from "./getReadingObstacleBoxes";
import { shiftReadingObstacleBoxes } from "./readingShapeHelpers";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReadingBuildContext } from "./getReadingBookSlots";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getReaderBadgeBounds(
  baseSlot: WrappedTextSlot,
  index: number,
  canonicalX: number,
  canonicalY: number,
  context: Readonly<ReadingBuildContext>,
): StockTextRectangle {
  const { timeline, metrics } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  return timeline.reduce<StockTextRectangle>((currentBounds, pose) => {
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
      ...pose.books.flatMap((book) => {
        return getReadingBookObstacleBoxes(book, metrics);
      }),
      ...pose.learners.flatMap((learner) => {
        return getReadingLearnerObstacleBoxes(learner, metrics);
      }),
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
  }, STOCK_TEXT_CANVAS);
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

function _getRosterSlots(
  context: Readonly<ReadingBuildContext>,
  index: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const learner = input.learners[index];
  const column = index % 4;
  const row = Math.floor(index / 4);
  return [
    getStockLabelSlot(
      theme,
      SHARED_READING_ITEM,
      ["learners", index, "number"],
      String(index + 1),
      36 + column * 230,
      125 + row * 45,
      20,
      12,
      1,
    ),
    getStockLabelSlot(
      theme,
      SHARED_READING_ITEM,
      ["learners", index, "label"],
      learner.label,
      62 + column * 230,
      125 + row * 45,
      200,
      12,
      2,
    ),
  ];
}

/** Declares moving reader number badges and fixed roster labels. */
export function getReadingLearnerSlots(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot[] {
  return context.input.learners.flatMap((_learner, index) => {
    return [
      _getLearnerBadgeSlot(context, index),
      ..._getRosterSlots(context, index),
    ];
  });
}
