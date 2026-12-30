/** A measured rectangle, in viewport pixels. */
export type BoxRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

/** Which side of a block another lands on, in reading order. */
export type BlockSide = "before" | "after";

/** Blocks from top to bottom: the page, a column, or the inside of a box. */
export type StackBox = {
  rect: BoxRect;
  lines: LineBox[];

  /** Whether blocks can stand side by side here. They cannot in a column. */
  canHoldRows: boolean;
};

/** One block as measured on screen, with the stacks inside it. */
export type LineBox = {
  position: number;
  nodeSize: number;
  kind: "block" | "row" | "box";
  rect: BoxRect;

  /** A row's columns, the inside of a box, or nothing. */
  stacks: StackBox[];
};

/** Where a dragged block lands. Positions are document positions. */
export type BlockDropTarget =
  /** Between two blocks of a stack. */
  | { type: "insert"; position: number }
  /** Beside a block across the page, which makes a new row of the two. */
  | { type: "besideBlock"; position: number; side: BlockSide }
  /** As a new column of an existing row, at `columnIndex`. */
  | { type: "besideColumn"; rowPosition: number; columnIndex: number };
