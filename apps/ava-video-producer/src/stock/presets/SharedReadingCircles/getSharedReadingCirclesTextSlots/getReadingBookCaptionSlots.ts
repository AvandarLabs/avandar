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
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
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

function _getCaptionObstacles(
  context: Readonly<ReadingBuildContext>,
): StockObstacleBox[] {
  return [...context.tableObstacles, ...context.learnerObstaclesByPose.flat()];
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

function _clearCaptionSlot(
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
  const obstacles = _getCaptionObstacles(context);
  const isBookLabelBlank =
    _getGroupBook(context, groupIndex).label.trim().length === 0;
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
    _clearCaptionSlot(numberBase, obstacles, seatDiagnostic),
    _clearCaptionSlot(labelBase, obstacles, seatDiagnostic),
    _clearCaptionSlot(
      pageBase,
      obstacles,
      isBookLabelBlank ? seatDiagnostic : undefined,
    ),
  ];
}
