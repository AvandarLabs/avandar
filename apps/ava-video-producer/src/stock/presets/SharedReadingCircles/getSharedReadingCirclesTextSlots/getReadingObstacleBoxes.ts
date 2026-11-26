import { ReadingBookShared } from "../ReadingBook/ReadingBookShared";
import {
  READING_UNIT_HALF_STROKE,
  type ReadingBookPose,
  type ReadingLearnerPose,
  type ReadingThemeMetrics,
} from "../SharedReadingCirclesTextGeometry";
import {
  getReadingClosedPolygonBoxes,
  getReadingPersonBoxes,
  getReadingSeatBoxes,
} from "./readingShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SharedReadingCircles.schema";

function _getBookCoverBoxes(
  book: Readonly<ReadingBookPose>,
  defaultHalf: number,
): StockObstacleBox[] {
  const { bookX, bookY, halfWidth } = book;
  return getReadingClosedPolygonBoxes(
    [
      { x: bookX - halfWidth, y: bookY - 19 },
      { x: bookX - 3, y: bookY - 19 },
      { x: bookX, y: bookY - 14 },
      { x: bookX + 3, y: bookY - 19 },
      { x: bookX + halfWidth, y: bookY - 19 },
      { x: bookX + halfWidth, y: bookY + 19 },
      { x: bookX + 3, y: bookY + 19 },
      { x: bookX, y: bookY + 23 },
      { x: bookX - 3, y: bookY + 19 },
      { x: bookX - halfWidth, y: bookY + 19 },
    ],
    defaultHalf,
  );
}

/** Returns world bounding boxes for one physical book cover and page turn. */
export function getReadingBookObstacleBoxes(
  book: Readonly<ReadingBookPose>,
  metrics: Readonly<ReadingThemeMetrics>,
): StockObstacleBox[] {
  const coverBoxes = _getBookCoverBoxes(book, metrics.defaultHalf);
  if (book.pageTurn <= 0 || book.pageTurn >= 1) {
    return coverBoxes;
  }
  const leafX = book.bookX + (1 - 2 * book.pageTurn) * 34;
  return [
    ...coverBoxes,
    ...getReadingClosedPolygonBoxes(
      [
        { x: book.bookX, y: book.bookY - 15 },
        { x: leafX, y: book.bookY - 21 },
        { x: leafX, y: book.bookY + 14 },
        { x: book.bookX, y: book.bookY + 21 },
      ],
      READING_UNIT_HALF_STROKE,
    ),
  ];
}

/** Returns static obstacle boxes for the authored front or side shelf. */
export function getReadingShelfObstacleBoxes(
  startingShelf: Input["startingShelf"],
  metrics: Readonly<ReadingThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.emphasisHalf;
  if (startingShelf === "front") {
    return [
      { xMin: 65, xMax: 920, yMin: 275 - half, yMax: 275 + half },
      { xMin: 75 - half, xMax: 75 + half, yMin: 275, yMax: 290 },
      { xMin: 910 - half, xMax: 910 + half, yMin: 275, yMax: 290 },
    ];
  }
  return [
    { xMin: 65 - half, xMax: 65 + half, yMin: 228, yMax: 440 },
    { xMin: 65, xMax: 140, yMin: 275 - half, yMax: 275 + half },
    { xMin: 65, xMax: 140, yMin: 330 - half, yMax: 330 + half },
    { xMin: 65, xMax: 140, yMin: 385 - half, yMax: 385 + half },
    { xMin: 65, xMax: 140, yMin: 440 - half, yMax: 440 + half },
  ];
}

/** Returns world obstacle boxes for one reader's person glyph and seat. */
export function getReadingLearnerObstacleBoxes(
  learner: Readonly<ReadingLearnerPose>,
  metrics: Readonly<ReadingThemeMetrics>,
): StockObstacleBox[] {
  return [
    ...getReadingPersonBoxes(
      learner.x,
      learner.y,
      learner.isCarrying ? "walking" : "seated",
      metrics.personHalf,
    ),
    ...getReadingSeatBoxes(
      learner.x,
      learner.y,
      learner.seatAngle,
      learner.seatProgress,
      metrics.defaultHalf,
    ),
  ];
}

/** Returns outer bounding box for one oval `ReadingTable` surface. */
export function getReadingTableOuterBox(
  tableX: number,
  metrics: Readonly<ReadingThemeMetrics>,
): StockObstacleBox {
  const half = metrics.defaultHalf;
  return {
    xMin: tableX - ReadingBookShared.TABLE_RADIUS_X - half,
    xMax: tableX + ReadingBookShared.TABLE_RADIUS_X + half,
    yMin: 330 - ReadingBookShared.TABLE_RADIUS_Y - half,
    yMax: 330 + ReadingBookShared.TABLE_RADIUS_Y + half,
  };
}
