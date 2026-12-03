import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  READING_UNIT_HALF_STROKE,
  SHARED_READING_ITEM,
  createReadingNeighbor,
  getReadingSlotDiagnostic,
  getReadingTableX,
  type ReadingFramePose,
  type ReadingThemeMetrics,
} from "../SharedReadingCirclesTextGeometry";
import { getReadingBookCaptionSlots } from "./getReadingBookCaptionSlots";
import { getReadingTableOuterBox } from "./getReadingObstacleBoxes";
import { shiftReadingObstacleBoxes } from "./readingShapeHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedReadingCircles.schema";

/** Shared theme, timeline, and obstacle context for Shared Reading slots. */
export type ReadingBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ReadingFramePose[];
  metrics: ReadingThemeMetrics;
  bookObstaclesByPose: ReadonlyArray<
    ReadonlyArray<readonly StockObstacleBox[]>
  >;
  learnerObstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>;
  tableObstacles: readonly StockObstacleBox[];
  shelfObstacles: readonly StockObstacleBox[];
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _getBookKeyCircleInnerBounds(
  baseSlot: WrappedTextSlot,
  tableX: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 20,
    height: 20,
    radius: 10,
    stroke: READING_UNIT_HALF_STROKE,
    top: 320,
  });
  return {
    x: tableX - 10 + READING_UNIT_HALF_STROKE + inset,
    y: 320 + READING_UNIT_HALF_STROKE,
    width: Math.max(0.01, 20 - (READING_UNIT_HALF_STROKE + inset) * 2),
    height: Math.max(0.01, 20 - READING_UNIT_HALF_STROKE * 2),
  };
}

function _getBookKeyAvailableBounds(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
  tableX: number,
  baseSlot: WrappedTextSlot,
): StockTextRectangle {
  const circleInner = _getBookKeyCircleInnerBounds(baseSlot, tableX);
  const bands = getStockSlotLineBounds(baseSlot);
  const initial: StockBoundsEdges = {
    left: circleInner.x,
    top: circleInner.y,
    right: circleInner.x + circleInner.width,
    bottom: circleInner.y + circleInner.height,
  };
  return context.timeline.reduce<StockTextRectangle>(
    (currentBounds, pose, poseIndex) => {
      const book = pose.books[groupIndex];
      const deltaX = book.bookX - tableX;
      const deltaY = book.bookY - 330;
      const poseCanvas: StockTextRectangle = {
        x: STOCK_TEXT_CANVAS.x - deltaX,
        y: STOCK_TEXT_CANVAS.y - deltaY,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      };
      const foreground = [
        ...context.learnerObstaclesByPose[poseIndex],
        ...context.bookObstaclesByPose[poseIndex].slice(groupIndex + 1).flat(),
      ];
      const cleared = getBoundsClearedOfObstacles({
        bands,
        initial,
        obstacles: shiftReadingObstacleBoxes(foreground, deltaX, deltaY),
      });
      return getIntersectedStockBounds(
        currentBounds,
        getIntersectedStockBounds(cleared, poseCanvas),
      );
    },
    circleInner,
  );
}

function _getBookKeySlot(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
): WrappedTextSlot {
  const tableX = getReadingTableX(context.input, groupIndex);
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      SHARED_READING_ITEM,
      ["readingGroups", groupIndex, "bookKey"],
      String(groupIndex + 1),
      tableX,
      334,
      18,
      12,
      1,
    ),
    anchor: "middle",
  };
  return {
    ...baseSlot,
    availableBounds: _getBookKeyAvailableBounds(
      context,
      groupIndex,
      tableX,
      baseSlot,
    ),
    ...getReadingSlotDiagnostic({
      theme: context.theme,
      shapeNeighbor: createReadingNeighbor(
        `readingGroups.${groupIndex}.bookCircle`,
        "sketch.shape",
      ),
      motionKinds: ["travel", "entrance", "exit"],
      motionNeighbor: createReadingNeighbor(
        "readingGroups.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getGroupCountObstacles(
  context: Readonly<ReadingBuildContext>,
  tableX: number,
): StockObstacleBox[] {
  const mountedObstacles =
    context.input.startingShelf === "front"
      ? context.learnerObstaclesByPose
      : context.learnerObstaclesByPose.slice(118);
  return [
    getReadingTableOuterBox(tableX, context.metrics),
    ...mountedObstacles.flat(),
  ];
}

function _getGroupCountSlot(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (!input.showGroupCounts) {
    return [];
  }
  const group = input.readingGroups[groupIndex];
  const tableX = getReadingTableX(input, groupIndex);
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_READING_ITEM,
      ["readingGroups", groupIndex, "groupCount"],
      `${group.learnerIds.length} / ${input.learners.length}`,
      tableX,
      416,
      80,
      14,
      1,
    ),
    anchor: "middle",
  };
  return [
    {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: CANVAS_EDGES,
        obstacles: _getGroupCountObstacles(context, tableX),
      }),
      ...getReadingSlotDiagnostic({
        theme,
        shapeNeighbor: createReadingNeighbor("readingTable", "sketch.shape"),
        motionKinds: ["travel"],
        motionNeighbor: createReadingNeighbor(
          "readingGroups.motion",
          "motion.travel.easing",
        ),
      }),
    },
  ];
}

/** Declares moving book keys, optional group counts, book labels, and pages. */
export function getReadingBookSlots(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot[] {
  return context.input.readingGroups.flatMap((_group, groupIndex) => {
    return [
      _getBookKeySlot(context, groupIndex),
      ..._getGroupCountSlot(context, groupIndex),
      ...getReadingBookCaptionSlots(context, groupIndex),
    ];
  });
}
