import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  localX?: number;
  localY?: number;
  color?: string;
};

/**
 * Paints one checked `disclosure-aperture` label, preserving group-local
 * coordinates inside transformed field rows while matching preflight layout.
 */
export function DisclosureCheckedLabel({
  slotId,
  localX,
  localY,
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
  const positionedSlot = {
    ...fitted.slot,
    x: localX ?? slot.x,
    y: localY ?? slot.y,
  };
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
