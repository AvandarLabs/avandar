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
  x?: number;
  y?: number;
  color?: string;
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
 * Paints one checked `referral-return-acknowledgement` label after verifying
 * its live text matches the declared slot or envelope without changing Classic
 * SVG markup.
 */
export function ReferralReturnCheckedLabel({
  slotId,
  text,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  _assertLiveTextMatchesSlot(slot, text);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const resolvedColor = color ?? data.color;
  const slotContext = text === slot.text ? slot : { ...slot, text };
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext,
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
  const positionedSlot =
    x === undefined && y === undefined
      ? fitted.slot
      : { ...fitted.slot, x: x ?? fitted.slot.x, y: y ?? fitted.slot.y };
  return fitted.profile === "generic" ? (
    <GenericFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={resolvedColor}
      slotId={slot.slotId}
    />
  ) : (
    <ClassicFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={resolvedColor}
    />
  );
}
