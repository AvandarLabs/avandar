import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { FitTextSize } from "../FitText/wrapTextToLines";

/** A label, the column it is set in, and where the room under it ends. */
export type LabelRoom = {
  text: string;
  x: number;
  /** The first baseline. */
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  anchor?: "start" | "middle" | "end";
  /** Where the room under the label ends. Its letters may reach right here. */
  bottom: number;
  /** Names the authored field, and what the label must stay inside. */
  fit: TextFitHint;
};

type Options = LabelRoom & {
  /** The theme's type style. */
  role: ResolvedTypeStyle;
  /** The graphic a failure names. */
  item: string;
};

/** The label's slot at the theme's line height, whatever the room is. */
export function getRoomyLabelSlot({
  bottom: _bottom,
  fit,
  ...options
}: Readonly<Options>): WrappedTextSlot {
  return getWrappedSlotFromHint({
    ...options,
    hint: fit,
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
  });
}
