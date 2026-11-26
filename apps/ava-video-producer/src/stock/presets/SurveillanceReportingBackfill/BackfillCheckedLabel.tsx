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
  x?: number;
  y?: number;
};

/**
 * Paints one checked `surveillance-reporting-backfill` label inside a `<g>`
 * wrapper at its static or live pose while preserving Classic SVG markup.
 */
export function BackfillCheckedLabel({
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
    fontSize: slot.fontSize as FitTextSize,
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
