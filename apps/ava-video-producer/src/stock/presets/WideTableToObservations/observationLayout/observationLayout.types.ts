import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Column } from "../columnHelpers";

/** A part of the stage that a label or a card has to itself. */
export type Room = { x: number; width: number; top: number; bottom: number };

/** The type sizes of the graphic. */
export type ObservationType = {
  /** Subjects, measures and values. */
  data: FitTextSize;
  /** Units under the measures, and the heads of the result. */
  side: FitTextSize;
  /** The small place numbers in the corners. */
  place: FitTextSize;
};

/** One table: its columns, its heads, and the height of all of its rows. */
export type TableLayout = {
  columns: Column[];
  head: { top: number; bottom: number };
  rowHeight: number;
};

/** Where everything of the graphic stands. */
export type ObservationLayout = {
  type: ObservationType;
  captions: { source: Room; result: Room };
  /** The subjects, then a column for each measure. */
  table: TableLayout & {
    /** Where the unit of a measure starts, under its name. */
    unitTop: number;
  };
  /** Subject, measure, value and unit, with free room for place numbers. */
  result: TableLayout;
  /** The widest place number, and what keeps it clear of the words. */
  placeWidth: number;
  /** How wide the word for a missing value is painted. 0 without one. */
  missingWidth: number;
};
