import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** Some words with the room they have, before their type size is known. */
export type FundingLabelRoom = {
  /** The authored field, for example `labels.pool`. */
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  anchor: "start" | "middle" | "end";
  width: number;
  maxLines: number;
  /** Where the tops of the first letters and the last tails may reach. */
  top: number;
  bottom: number;
  /** Which of the two the words keep to. They start at the top by default. */
  side?: "top" | "bottom";
};

/** A step of the theme's type scale, and the size long words come down to. */
export type FundingLabelSize = { step: "xs" | "md"; usual: FitTextSize };
