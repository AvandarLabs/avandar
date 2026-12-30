import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** One text of the picture and the column it is set in. */
export type TextBlock = {
  text: string;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  fontSize: FitTextSize;
  width: number;
  maxLines: number;
};

/** A text whose lines are known, but not yet its place. */
export type MeasuredText = TextBlock & {
  /** Width of its longest line. */
  inkWidth: number;
  numLines: number;
};

/** A text with its place on the canvas, ready for `UncertaintyText`. */
export type PlacedText = MeasuredText & {
  x: number;
  /** Baseline of the first line. */
  y: number;
  anchor: "start" | "middle" | "end";
  lineHeight: number;
};
