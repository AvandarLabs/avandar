import { ClassicFitText } from "../../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../../primitives/FitText/GenericFitText";
import {
  getFittedStockTextLayout,
  type FitTextSize,
} from "../../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  x: number;
  y: number;
  fontSize: FitTextSize;
  color?: string;
};

/**
 * Paints one checked section label in local page coordinates inside the
 * translated `ReportPage` group while validating against its canvas slot.
 */
export function ReportPageLabel({
  slotId,
  x,
  y,
  fontSize,
  color,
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
    fontSize,
    maxLines: slot.maxLines,
    breakLongWords: slot.breakLongWords,
    normalizeWhitespace: slot.normalizeWhitespace,
  });
  const localSlot = { ...fitted.slot, x, y };
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={{ ...fitted, slot: localSlot }}
        color={color ?? data.color}
        slotId={slot.slotId}
      />
    );
  }
  return (
    <ClassicFitText
      fitted={{ ...fitted, slot: localSlot }}
      color={color ?? data.color}
    />
  );
}
