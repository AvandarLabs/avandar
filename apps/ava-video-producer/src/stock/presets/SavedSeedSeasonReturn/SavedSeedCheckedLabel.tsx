import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
};

function _assertLiveTextMatchesSlot(
  slot: Readonly<WrappedTextSlot>,
  text: string,
): void {
  const allowedTexts = new Set([slot.text, ...(slot.envelopeTexts ?? [])]);
  if (!allowedTexts.has(text)) {
    throw new Error(`${slot.item}/${slot.slotId}: invalid-input slotContext`);
  }
}

/**
 * Paints one checked `saved-seed-season-return` label after verifying its live
 * text matches the declared slot or envelope without changing Classic markup.
 */
export function SavedSeedCheckedLabel({
  slotId,
  text,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  _assertLiveTextMatchesSlot(slot, text);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const activeSlot = text === slot.text ? slot : { ...slot, text };
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext: activeSlot,
    x: activeSlot.x,
    y: activeSlot.y,
    anchor: activeSlot.anchor,
    text,
    width: activeSlot.width,
    fontSize: getFitTextSizeFromSlot(activeSlot),
    maxLines: activeSlot.maxLines,
    breakLongWords: activeSlot.breakLongWords,
    normalizeWhitespace: activeSlot.normalizeWhitespace,
  });
  return fitted.profile === "generic" ? (
    <GenericFitText fitted={fitted} color={data.color} slotId={slot.slotId} />
  ) : (
    <ClassicFitText fitted={fitted} color={data.color} />
  );
}
