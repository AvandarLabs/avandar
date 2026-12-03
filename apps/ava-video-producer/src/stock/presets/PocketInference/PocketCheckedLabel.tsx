import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  y?: number;
  color?: string;
};

/**
 * Paints one checked `pocket-inference` label at its static or live pose
 * baseline while preserving Classic SVG markup.
 */
export function PocketCheckedLabel({
  slotId,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const resolvedColor = color ?? data.color;
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext: slot,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    text: slot.text,
    width: slot.width,
    fontSize: getFitTextSizeFromSlot(slot),
    maxLines: slot.maxLines,
    breakLongWords: slot.breakLongWords,
    normalizeWhitespace: slot.normalizeWhitespace,
  });
  const positionedSlot = y === undefined ? fitted.slot : { ...fitted.slot, y };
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
