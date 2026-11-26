import { propEq } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_READING_ITEM,
  createReadingNeighbor,
  getReadingCaptionX,
  getReadingSlotDiagnostic,
} from "../SharedReadingCirclesTextGeometry";
import { getReadingLearnerObstacleBoxes } from "./getReadingObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { ReadingBuildContext } from "./getReadingBookSlots";

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getLearnerObstacleBoxes(
  context: Readonly<ReadingBuildContext>,
): ObstacleBox[] {
  return context.timeline.flatMap((pose) => {
    return pose.learners.flatMap((learner) => {
      return getReadingLearnerObstacleBoxes(learner, context.metrics);
    });
  });
}

function _getGroupBook(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
): { label: string; pageLabel: string } {
  const group = context.input.readingGroups[groupIndex];
  const book = context.input.books.find(propEq("id", group.bookId));
  if (!book) {
    throw new Error(`Missing reading book ${group.bookId}`);
  }
  return book;
}

function _createNumberSlot(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
  captionX: number,
): WrappedTextSlot {
  return getStockLabelSlot(
    context.theme,
    SHARED_READING_ITEM,
    ["readingGroups", groupIndex, "number"],
    String(groupIndex + 1),
    captionX - 107,
    450,
    20,
    14,
    1,
  );
}

function _createBookLabelSlots(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
  captionX: number,
): readonly [WrappedTextSlot, WrappedTextSlot] {
  const book = _getGroupBook(context, groupIndex);
  return [
    {
      ...getStockLabelSlot(
        context.theme,
        SHARED_READING_ITEM,
        ["readingGroups", groupIndex, "bookLabel"],
        book.label,
        captionX + 12,
        450,
        190,
        14,
        3,
      ),
      anchor: "middle",
    },
    {
      ...getStockLabelSlot(
        context.theme,
        SHARED_READING_ITEM,
        ["readingGroups", groupIndex, "pageLabel"],
        book.pageLabel,
        captionX,
        513,
        210,
        12,
        3,
      ),
      anchor: "middle",
    },
  ];
}

/** Declares reading group number, book title, and page-label slots. */
export function getReadingBookCaptionSlots(
  context: Readonly<ReadingBuildContext>,
  groupIndex: number,
): WrappedTextSlot[] {
  const captionX = getReadingCaptionX(context.input, groupIndex);
  const numberBase = _createNumberSlot(context, groupIndex, captionX);
  const [labelBase, pageBase] = _createBookLabelSlots(
    context,
    groupIndex,
    captionX,
  );
  const learnerObstacles = _getLearnerObstacleBoxes(context);
  const seatDiagnostic = getReadingSlotDiagnostic({
    theme: context.theme,
    shapeNeighbor: createReadingNeighbor("readingSeats", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createReadingNeighbor(
      "readingGroups.motion",
      "motion.travel.easing",
    ),
  });
  return [
    {
      ...numberBase,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(numberBase),
        initial: CANVAS_EDGES,
        obstacles: learnerObstacles,
      }),
      ...seatDiagnostic,
    },
    {
      ...labelBase,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(labelBase),
        initial: CANVAS_EDGES,
        obstacles: learnerObstacles,
      }),
      ...seatDiagnostic,
    },
    pageBase,
  ];
}
