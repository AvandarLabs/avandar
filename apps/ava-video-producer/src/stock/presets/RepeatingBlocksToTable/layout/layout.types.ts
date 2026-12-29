import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** How much room a label takes from left to right. */
export type LabelSpan = {
  /** How wide it is painted, with the theme's letter spacing. */
  width: number;
  /** The narrowest room in which it is not broken into more lines. */
  roomWidth: number;
};

/** A column of the stage that a label has to itself. */
export type Room = { x: number; width: number; top: number; bottom: number };

/** The box around what is said about a field, in a section or in a cell. */
export type ValueBox = Room & {
  /** Where its words start and end, inside the box. */
  words: Room;
};

/** One field of a section: its name, and what the section says about it. */
export type SourceLine = { label: Room; value: ValueBox };

/** A section and the row of the table beside it. */
export type RowLayout = {
  /** The height that the names of section and row share with the values. */
  middle: number;
  /** The section's name, after its number if there is one. */
  heading: Room;
  /** The row's name in the table. */
  name: Room;
  /** The section's name on a value that is on its way. */
  tag: LabelSpan;
  /** Top and bottom of the row's cards. */
  top: number;
  bottom: number;
  lines: SourceLine[];
  /** One box for each field, in the order of the fields. */
  cells: ValueBox[];
};

/** Where everything of the graphic stands at one type size. */
export type TableLayout = {
  fontSize: FitTextSize;
  /** The size of the section's name on a value that is on its way. */
  tagSize: FitTextSize;
  /** Whether every value has a free way from its line to its cell. */
  isTraveling: boolean;
  /** The room a number takes before a name. 0 without numbers. */
  ordinalWidth: number;
  captions: { source: Room; result: Room };
  table: { left: number; nameWidth: number; columnWidth: number };
  heads: { top: number; bottom: number; labels: Room[] };
  rows: RowLayout[];
};
