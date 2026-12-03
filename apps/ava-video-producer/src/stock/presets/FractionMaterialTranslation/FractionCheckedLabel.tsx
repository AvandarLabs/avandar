import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
import { FitText } from "../../primitives/FitText/FitText";
import { GenericFitText } from "../../primitives/FitText/GenericFitText";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getFittedStockTextLayout } from "../../primitives/FitText/wrapTextToLines";
import { useStockWrappedTextSlot } from "../../primitives/useStockWrappedTextSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CheckedWrappedTextSlotContext } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  x?: number;
  color?: string;
};

function _fitCheckedSlot(
  slot: Readonly<CheckedWrappedTextSlotContext>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
): ReturnType<typeof getFittedStockTextLayout> {
  return getFittedStockTextLayout({
    role,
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
}

/**
 * Paints one checked `fraction-material-translation` label at static or
 * live-pose coordinates while keeping Classic SVG markup byte-identical.
 */
export function FractionCheckedLabel({
  slotId,
  x,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (x === undefined) {
    return (
      <FitText
        slotContext={slot}
        text={slot.text}
        x={slot.x}
        y={slot.y}
        width={slot.width}
        fontSize={getFitTextSizeFromSlot(slot)}
        maxLines={slot.maxLines}
        anchor={slot.anchor}
        breakLongWords={slot.breakLongWords}
        normalizeWhitespace={slot.normalizeWhitespace}
        color={color}
      />
    );
  }
  const fitted = _fitCheckedSlot(slot, data);
  const positioned = { ...fitted, slot: { ...fitted.slot, x } };
  return positioned.profile === "generic" ? (
    <GenericFitText
      fitted={positioned}
      color={color ?? data.color}
      slotId={slot.slotId}
    />
  ) : (
    <ClassicFitText fitted={positioned} color={color ?? data.color} />
  );
}
