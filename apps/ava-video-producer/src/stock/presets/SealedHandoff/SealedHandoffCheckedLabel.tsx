import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  liveY?: number;
  overrideText?: string;
  color?: string;
};

/**
 * Paints one checked `sealed-handoff` label at its live pose or active state
 * text while keeping preflight layout and Classic SVG markup exact.
 */
export function SealedHandoffCheckedLabel({
  slotId,
  liveY,
  overrideText,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const resolvedColor = color ?? data.color;
  const activeSlot: CheckedWrappedTextSlotContext =
    overrideText === undefined ? slot : { ...slot, text: overrideText };
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext: activeSlot,
    x: activeSlot.x,
    y: activeSlot.y,
    anchor: activeSlot.anchor,
    text: activeSlot.text,
    width: activeSlot.width,
    fontSize: getFitTextSizeFromSlot(activeSlot),
    maxLines: activeSlot.maxLines,
    breakLongWords: activeSlot.breakLongWords,
    normalizeWhitespace: activeSlot.normalizeWhitespace,
  });
  const positionedSlot =
    liveY === undefined ? fitted.slot : { ...fitted.slot, y: liveY };
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={{ ...fitted, slot: positionedSlot }}
        color={resolvedColor}
        slotId={slot.slotId}
      />
    );
  }
  return (
    <ClassicFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={resolvedColor}
    />
  );
}
