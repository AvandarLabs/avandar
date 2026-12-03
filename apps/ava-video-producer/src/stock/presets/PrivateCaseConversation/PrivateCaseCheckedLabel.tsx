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
  x?: number;
};

/**
 * Paints one checked `private-case-conversation` label at its static or live
 * moving horizontal coordinate after validating live text against the slot.
 */
export function PrivateCaseCheckedLabel({
  slotId,
  text,
  x,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  if (text !== slot.text || (x !== undefined && !Number.isFinite(x))) {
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
  const positionedSlot = x === undefined ? fitted.slot : { ...fitted.slot, x };
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={{ ...fitted, slot: positionedSlot }}
        color={data.color}
        slotId={slot.slotId}
      />
    );
  }
  return (
    <ClassicFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={data.color}
    />
  );
}
