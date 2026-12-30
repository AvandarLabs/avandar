/** A place on the stage. */
export type Point = { x: number; y: number };

/** A box on the stage. */
export type Box = Point & { width: number; height: number };

function _getBox([x, y, width, height]: readonly [
  number,
  number,
  number,
  number,
]): Box {
  return { x, y, width, height };
}

/** The page that is given away, where it starts. */
export const PAGE: Box = _getBox([60, 26, 300, 346]);
/** From the page's top edge to its words, and from the last to the bottom. */
export const PAGE_PADDING = 14;

/** The place at the recipient's where the page is put. */
export const BAY: Box = _getBox([550, 18, 350, 362]);

/** The left side of the page once it stands in the middle of its place. */
export const DOCKED_X = BAY.x + (BAY.width - PAGE.width) / 2;

/** Where the decision and the heading of the list start. */
export const REGISTER_LEFT = 60;
/** The edge that the list's marks hang on, as they hang on the page. */
export const REGISTER_MARK_X = 64;
/** The top of the first row. */
export const REGISTER_TOP = 442;
/** Where the rows end. */
export const REGISTER_RIGHT = 900;

/** The columns of a row, each with room to the next one. */
export const REGISTER_COLUMNS: Record<
  "label" | "owner" | "dueLabel",
  { x: number; width: number }
> = {
  /** What is open. */
  label: { x: 92, width: 312 },
  /** Who takes care of it. */
  owner: { x: 416, width: 212 },
  /** Until when. */
  dueLabel: { x: 640, width: 260 },
};

/** The lane of the first line beside the page. The others are further out. */
export const FIRST_LANE_X = 40;
/** From one lane to the next. */
export const LANE_GAP = 8;
/** The size of the port that a line ends on. */
export const PORT_RADIUS = 3;
