import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** Some words with the room they have, before their type size is known. */
export type CargoLabelRoom = {
  /** The authored field, for example `carriers.0.handoffLabel`. */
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
  /**
   * Whether a font with measured letters keeps the theme's spacing as it is.
   * Words that then leave the canvas are refused instead of moved closer.
   */
  isExact?: boolean;
};

/** A step of the theme's type scale, and the size it has in Classic. */
export type CargoLabelSize = { step: "xs" | "md"; usual: FitTextSize };
