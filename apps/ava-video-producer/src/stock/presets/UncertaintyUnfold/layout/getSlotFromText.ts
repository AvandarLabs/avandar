import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { PlacedText } from "./TextBlock.types";

/**
 * The slot of one placed text. The layout measures it to count lines and
 * `UncertaintyText` paints it, so both always break a text the same way.
 */
export function getSlotFromText({
  text: block,
  role,
}: Readonly<{
  text: Omit<PlacedText, "inkWidth" | "numLines">;
  role: ResolvedTypeStyle;
}>): WrappedTextSlot {
  const { slotId, fieldPath, lineHeight, ...geometry } = block;
  return getWrappedSlotFromHint({
    ...geometry,
    role: { ...role, lineHeight },
    hint: { slotId, fieldPath },
    item: "uncertainty-unfold",
    tokenPath: "text.graphic.data",
    normalizeWhitespace: true,
    breakLongWords: true,
  });
}
