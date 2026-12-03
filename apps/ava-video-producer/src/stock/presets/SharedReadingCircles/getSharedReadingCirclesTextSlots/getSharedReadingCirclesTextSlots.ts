import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_READING_ITEM,
  createReadingNeighbor,
  getReadingSlotDiagnostic,
  getReadingTableX,
  getReadingThemeMetrics,
  getReadingTimelineFromTheme,
} from "../SharedReadingCirclesTextGeometry";
import {
  getReadingBookSlots,
  type ReadingBuildContext,
} from "./getReadingBookSlots";
import { getReadingClearanceRelations } from "./getReadingClearanceRelations";
import { getReadingLearnerSlots } from "./getReadingLearnerSlots";
import {
  getReadingBookObstacleBoxes,
  getReadingLearnerObstacleBoxes,
  getReadingShelfObstacleBoxes,
  getReadingTableOuterBox,
} from "./getReadingObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedReadingCircles.schema";

type CenteredHeadingSlotOptions = {
  theme: ResolvedVideoTheme;
  path: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  size: FitTextSize;
  maxLines: number;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

function _createCenteredHeadingSlot(
  options: Readonly<CenteredHeadingSlotOptions>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      options.theme,
      SHARED_READING_ITEM,
      options.path,
      options.text,
      options.x,
      options.y,
      options.maxWidth,
      options.size,
      options.maxLines,
    ),
    anchor: "middle",
  };
}

function _getTopCountSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  if (!input.showGroupCounts) {
    return [];
  }
  return [
    _createCenteredHeadingSlot({
      theme,
      path: ["counts", "books"],
      text: String(input.books.length),
      x: 250,
      y: 78,
      maxWidth: 410,
      size: 24,
      maxLines: 1,
    }),
    _createCenteredHeadingSlot({
      theme,
      path: ["counts", "learners"],
      text: String(input.learners.length),
      x: 710,
      y: 78,
      maxWidth: 410,
      size: 24,
      maxLines: 1,
    }),
  ];
}

function _getReadersSlot(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot {
  const { input, theme } = context;
  const readersBase = _createCenteredHeadingSlot({
    theme,
    path: ["labels", "readers"],
    text: input.labels.readers,
    x: 480,
    y: 103,
    maxWidth: 850,
    size: 14,
    maxLines: 1,
  });
  const hasBlankRoster = input.learners.some((learner) => {
    return learner.label.trim().length === 0;
  });
  if (!hasBlankRoster) {
    return readersBase;
  }
  const obstacles = [
    ...context.shelfObstacles,
    ...context.learnerObstaclesByPose.flat(),
    ...context.bookObstaclesByPose.flat(2),
  ];
  return {
    ...readersBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(readersBase),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getReadingSlotDiagnostic({
      theme,
      shapeNeighbor: createReadingNeighbor("readingShelf", "sketch.shape"),
      motionKinds: ["travel", "entrance", "exit"],
      motionNeighbor: createReadingNeighbor(
        "learners.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getHeadingSlots(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  return [
    _createCenteredHeadingSlot({
      theme,
      path: ["labels", "books"],
      text: input.labels.books,
      x: 250,
      y: 27,
      maxWidth: 410,
      size: 14,
      maxLines: 2,
    }),
    _createCenteredHeadingSlot({
      theme,
      path: ["labels", "class"],
      text: input.labels.class,
      x: 710,
      y: 27,
      maxWidth: 410,
      size: 14,
      maxLines: 2,
    }),
    ..._getTopCountSlots(input, theme),
    _getReadersSlot(context),
  ];
}

function _getCaptionSlot(
  context: Readonly<ReadingBuildContext>,
): WrappedTextSlot {
  const { input, theme, tableObstacles, learnerObstaclesByPose } = context;
  const captionBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_READING_ITEM,
      ["caption"],
      input.caption,
      480,
      580,
      850,
      14,
      1,
    ),
    anchor: "middle",
  };
  const hasInterveningText =
    input.showGroupCounts ||
    input.books.some((book) => {
      return book.label.trim().length > 0 || book.pageLabel.trim().length > 0;
    });
  if (hasInterveningText) {
    return captionBase;
  }
  return {
    ...captionBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(captionBase),
      initial: CANVAS_EDGES,
      obstacles: [...tableObstacles, ...learnerObstaclesByPose.flat()],
    }),
    ...getReadingSlotDiagnostic({
      theme,
      shapeNeighbor: createReadingNeighbor("readingSeats", "sketch.shape"),
      motionKinds: ["travel"],
      motionNeighbor: createReadingNeighbor(
        "readingGroups.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

function _createBuildContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReadingBuildContext {
  const timeline = getReadingTimelineFromTheme(input, theme);
  const metrics = getReadingThemeMetrics(theme);
  return {
    input,
    theme,
    timeline,
    metrics,
    bookObstaclesByPose: timeline.map((pose) => {
      return pose.books.map((book) => {
        return getReadingBookObstacleBoxes(book, metrics);
      });
    }),
    learnerObstaclesByPose: timeline.map((pose) => {
      return pose.learners.flatMap((learner) => {
        return getReadingLearnerObstacleBoxes(learner, metrics);
      });
    }),
    tableObstacles: input.readingGroups.map((_group, groupIndex) => {
      return getReadingTableOuterBox(
        getReadingTableX(input, groupIndex),
        metrics,
      );
    }),
    shelfObstacles: getReadingShelfObstacleBoxes(input.startingShelf, metrics),
  };
}

/**
 * Declares heading, optional count, book key, book caption, moving learner
 * badge, roster, and footer slots for `shared-reading-circles`.
 */
export function getSharedReadingCirclesTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context = _createBuildContext(input, theme);
  const slots = [
    ..._getHeadingSlots(context),
    ...getReadingBookSlots(context),
    ...getReadingLearnerSlots(context),
    _getCaptionSlot(context),
  ];
  return withStockTextClearance(slots, getReadingClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
