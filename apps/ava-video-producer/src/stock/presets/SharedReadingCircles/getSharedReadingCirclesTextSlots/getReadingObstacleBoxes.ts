import { ReadingBookShared } from "../ReadingBook/ReadingBookShared";
import {
  READING_UNIT_HALF_STROKE,
  type ReadingBookPose,
  type ReadingLearnerPose,
  type ReadingThemeMetrics,
} from "../SharedReadingCirclesTextGeometry";
import {
  getReadingPersonBoxes,
  getReadingSeatBoxes,
} from "./readingShapeHelpers";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

/** Returns world bounding boxes for one physical book cover and page turn. */
export function getReadingBookObstacleBoxes(
  book: Readonly<ReadingBookPose>,
  metrics: Readonly<ReadingThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.defaultHalf;
  const coverBox: StockObstacleBox = {
    xMin: book.bookX - book.halfWidth - half,
    xMax: book.bookX + book.halfWidth + half,
    yMin: book.bookY - 19 - half,
    yMax: book.bookY + 23 + half,
  };
  if (book.pageTurn <= 0 || book.pageTurn >= 1) {
    return [coverBox];
  }
  const leafX = (1 - 2 * book.pageTurn) * 34;
  return [
    coverBox,
    {
      xMin: book.bookX + Math.min(0, leafX) - READING_UNIT_HALF_STROKE,
      xMax: book.bookX + Math.max(0, leafX) + READING_UNIT_HALF_STROKE,
      yMin: book.bookY - 21 - READING_UNIT_HALF_STROKE,
      yMax: book.bookY + 21 + READING_UNIT_HALF_STROKE,
    },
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
