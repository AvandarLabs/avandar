import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import {
  getFittedStockTextLayout,
  type FitTextSize,
} from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text?: string;
  x?: number;
  y?: number;
  color?: string;
};

/**
 * Paints one checked `referral-consent-withdrawal` label at its static or live
 * moving coordinates while preserving frame-invariant `envelopeTexts` and
 * Classic SVG markup.
 */
export function ConsentCheckedLabel({
  slotId,
  text,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const resolvedColor = color ?? data.color;
  const activeText = text ?? slot.text;
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    text: activeText,
    width: slot.width,
    fontSize: slot.fontSize as FitTextSize,
    maxLines: slot.maxLines,
    breakLongWords: slot.breakLongWords,
    normalizeWhitespace: slot.normalizeWhitespace,
  });
  const positionedSlot =
    x === undefined && y === undefined
      ? fitted.slot
      : { ...fitted.slot, x: x ?? fitted.slot.x, y: y ?? fitted.slot.y };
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
