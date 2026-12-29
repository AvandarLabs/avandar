import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { OPEN_CUE, OPENED_AT } from "./journalTimingHelpers";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "./JournalReceipts.schema";

type Direction = Input["foldDirection"];

type Point = { x: number; y: number };

/** Where one note is on a frame, and the place its receipt takes in it. */
export type JournalGeometry = Point & {
  width: number;
  height: number;
  /** The upper left corner of the receipt's place, once the journal is open. */
  receiptX: number;
  receiptY: number;
  receiptWidth: number;
  receiptHeight: number;
};

/** Notes side by side leave a gutter to the pocket and lanes under them. */
const COLUMN = { x: 20, y: 230, width: 146, height: 240, pitch: 148 };
/** Notes on top of each other leave a gutter to the pocket. */
const ROW = { x: 40, y: 192, width: 570, height: 62, pitch: 66 };
const COLUMN_RECEIPT_HEIGHT = 104;
const ROW_RECEIPT_WIDTH = 260;

function _getColumn({
  index,
  opening,
}: Readonly<{ index: number; opening: number }>): JournalGeometry {
  const { x, y, width, height, pitch } = COLUMN;
  const foldedPitch = 28;
  return {
    x: x + index * (foldedPitch + (pitch - foldedPitch) * opening),
    y,
    width,
    height,
    receiptX: x + index * pitch,
    receiptY: y + height - COLUMN_RECEIPT_HEIGHT,
    receiptWidth: width,
    receiptHeight: COLUMN_RECEIPT_HEIGHT,
  };
}

function _getRow({
  index,
  opening,
}: Readonly<{ index: number; opening: number }>): JournalGeometry {
  const { x, y, width, height, pitch } = ROW;
  const foldedPitch = 12;
  return {
    x,
    y: y + index * (foldedPitch + (pitch - foldedPitch) * opening),
    width,
    height,
    receiptX: x + width - ROW_RECEIPT_WIDTH,
    receiptY: y + index * pitch,
    receiptWidth: ROW_RECEIPT_WIDTH,
    receiptHeight: height,
  };
}

/**
 * One note's place on a frame, shared by the note, the receipt that docks in
 * it and that receipt's route. All notes are open before any label shows.
 */
export function getJournalGeometryFromFrame({
  index,
  frame,
  direction,
  motion,
}: Readonly<{
  index: number;
  frame: number;
  direction: Direction;
  motion: VideoMotion;
}>): JournalGeometry {
  const opening = getSteadyProgress({
    frame,
    from: OPEN_CUE,
    to: Math.min(OPEN_CUE + motion.scale(OPENED_AT - OPEN_CUE), OPENED_AT),
    easing: motion.travel.easing,
  });
  return direction === "horizontal"
    ? _getColumn({ index, opening })
    : _getRow({ index, opening });
}
