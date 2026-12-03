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
  text?: string;
  x?: number;
  y?: number;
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
 * Paints one checked `surveillance-reporting-backfill` label inside a `<g>`
 * wrapper at its static or live pose while preserving Classic SVG markup.
 */
export function BackfillCheckedLabel({
  slotId,
  text,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const activeText = text ?? slot.text;
  _assertLiveTextMatchesSlot(slot, activeText);
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext,
    x: slot.x,
    y: slot.y,
    anchor: slot.anchor,
    text: activeText,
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
