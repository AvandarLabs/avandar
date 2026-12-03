import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  localOrigin?: boolean;
};

/**
 * Paints one checked revenue-share label wrapped in a `<g>` container, either
 * at its declared global coordinates or at local `(0, 0)` inside a translated
 * period group.
 */
export function RevenueCheckedSlot({
  slotId,
  localOrigin = false,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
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
  const positionedSlot = localOrigin
    ? { ...fitted.slot, x: 0, y: 0 }
    : fitted.slot;
  return (
    <g>
      {fitted.profile === "generic" ? (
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
      )}
    </g>
  );
}
