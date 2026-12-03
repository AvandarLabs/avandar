import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
};

/**
 * Paints one checked `retail-shelf-replenishment` label after verifying its
 * live text matches the declared slot without changing Classic SVG markup.
 */
export function ShelfCheckedLabel({
  slotId,
  text,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  if (text !== slot.text) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext: slot,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    text,
    width: slot.width,
    fontSize: getFitTextSizeFromSlot(slot),
    maxLines: slot.maxLines,
    breakLongWords: slot.breakLongWords,
    normalizeWhitespace: slot.normalizeWhitespace,
  });
  if (fitted.profile === "generic") {
    return (
      <GenericFitText fitted={fitted} color={data.color} slotId={slot.slotId} />
    );
  }
  return <ClassicFitText fitted={fitted} color={data.color} />;
}
