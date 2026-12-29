/** Where something in the room lies, by its edges. */
type Bounds = {
  /** Its left edge. */
  left: number;
  /** Its upper edge. */
  top: number;
  /** Its right edge. */
  right: number;
  /** Its lower edge. */
  bottom: number;
};

/** A box, by its place and its size. */
type Box = {
  /** The left edge, or the middle of something that turns. */
  x: number;
  /** The upper edge, or the middle of something that turns. */
  y: number;
  /** How wide it is. */
  width: number;
  /** How high it is. */
  height: number;
};

/** The floor of the common activity. */
export const FLOOR: Bounds = { left: 155, top: 240, right: 605, bottom: 495 };
/** Where the line around the floor opens, around the lane that leads in. */
export const ENTRANCE: Pick<Bounds, "left" | "right"> = {
  left: 174,
  right: 238,
};
/** The lane every learner takes from the entrance on. */
export const LANE_X = 204;
/** The table, which turns around its middle. */
export const TABLE: Box = { x: 380, y: 370, width: 190, height: 70 };
/** The angle the table stands at until it is shared. */
export const TABLE_ANGLE = -12;
/** The board on the wall. */
export const BOARD: Box = { x: 340, y: 100, width: 350, height: 105 };
/** Every desk, seen from above. */
export const DESK: Pick<Box, "width" | "height"> = { width: 88, height: 42 };
/** The column of the words on the board. */
export const PRINT: Pick<Bounds, "top" | "bottom"> & Pick<Box, "x" | "width"> =
  { x: 360, top: 115, width: 310, bottom: 201 };
