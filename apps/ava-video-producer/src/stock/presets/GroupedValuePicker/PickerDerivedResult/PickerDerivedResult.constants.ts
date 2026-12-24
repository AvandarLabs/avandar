import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";

type ResultBox = {
  /** The left edge on the stage. */
  left: number;
  /** The top edge on the stage. */
  top: number;
  width: number;
  height: number;
};

/** The field that takes the result, on the stage. */
export const PICKER_RESULT_BOX: ResultBox = {
  /** The left edge on the stage. */
  left: 645,
  /** The top edge on the stage. */
  top: 340,
  /** From its left to its right edge. */
  width: 267,
  /** From its top to its bottom edge. */
  height: 195,
};

/** The corner of the field before the theme's corner style scales it. */
export const RESULT_CORNER = 6;

/** The words of the field start and end this far from its sides. */
export const RESULT_COLUMN: Pick<LabelRoom, "width"> & {
  /** The left edge of the words. */
  x: number;
} = {
  /** The left edge of the words. */
  x: 660,
  /** The widest a line gets. */
  width: 237,
};

/** The room of the field's name. */
export const RESULT_TITLE_ROOM: Pick<LabelRoom, "y" | "bottom" | "maxLines"> = {
  /** The first baseline. */
  y: 365,
  /** The end of the last line. */
  bottom: 389,
  /** The most lines a name gets. */
  maxLines: 3,
};
