import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  x?: number;
  y?: number;
};

/**
 * Paints one checked protected-work-boundary label wrapped in a `<g>`
 * container, optionally shifted to live animated request coordinates.
 */
export function BoundaryCheckedSlot({
  slotId,
  x,
  y,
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
  const positionedSlot =
    x !== undefined || y !== undefined
      ? { ...fitted.slot, x: x ?? fitted.slot.x, y: y ?? fitted.slot.y }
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
