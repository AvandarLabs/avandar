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
  includeShelf: boolean,
): StockObstacleBox[] {
  return [
    ...context.tableObstacles,
    ...(includeShelf ? context.shelfObstacles : []),
    ...context.learnerObstaclesByPose.flat(),
  ];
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

function _getCaptionDiagnostic(
  theme: ReadingBuildContext["theme"],
  includeExit: boolean,
): ReturnType<typeof getReadingSlotDiagnostic> {
  return getReadingSlotDiagnostic({
    theme,
    shapeNeighbor: createReadingNeighbor("readingSeats", "sketch.shape"),
    motionKinds: includeExit ? ["travel", "exit"] : ["travel"],
    motionNeighbor: createReadingNeighbor(
      "readingGroups.motion",
      "motion.travel.easing",
    ),
  });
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
  const isFrontShelf = context.input.startingShelf === "front";
  const obstaclesWithShelf = _getCaptionObstacles(context, true);
  const pageObstacles = isFrontShelf
    ? obstaclesWithShelf
    : _getCaptionObstacles(context, false);
  const isBookLabelBlank =
    _getGroupBook(context, groupIndex).label.trim().length === 0;
  const captionDiagnostic = _getCaptionDiagnostic(context.theme, true);
  const pageDiagnostic = isFrontShelf
    ? captionDiagnostic
    : _getCaptionDiagnostic(context.theme, false);
  return [
    _clearCaptionSlot(numberBase, obstaclesWithShelf, captionDiagnostic),
    _clearCaptionSlot(labelBase, obstaclesWithShelf, captionDiagnostic),
    _clearCaptionSlot(
      pageBase,
      pageObstacles,
      isBookLabelBlank ? pageDiagnostic : undefined,
    ),
  ];
}
