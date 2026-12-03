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
  liveX?: number;
  liveY?: number;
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
 * Paints one checked `shared-workshop-booking` label at its static or live
 * moving coordinates after verifying live text against the declared slot.
 */
export function SharedWorkshopCheckedLabel({
  slotId,
  text,
  liveX,
  liveY,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  _assertLiveTextMatchesSlot(slot, text);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const activeSlot = text === slot.text ? slot : { ...slot, text };
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext: activeSlot,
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
    liveX === undefined && liveY === undefined
      ? fitted.slot
      : {
          ...fitted.slot,
          x: liveX ?? fitted.slot.x,
          y: liveY ?? fitted.slot.y,
        };
  return fitted.profile === "generic" ? (
    <GenericFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={data.color}
      slotId={slot.slotId}
    />
  ) : (
    <ClassicFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={data.color}
    />
  );
}
