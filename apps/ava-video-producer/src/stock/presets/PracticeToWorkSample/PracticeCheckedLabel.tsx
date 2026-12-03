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
  y?: number;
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
 * Paints one checked `practice-to-work-sample` label at its static, moving, or
 * artifact-local pose while preserving Classic SVG markup byte-for-byte.
 */
export function PracticeCheckedLabel({
  slotId,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  if (x === undefined && y === undefined) {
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
  const positionedSlot = {
    ...fitted.slot,
    x: x ?? fitted.slot.x,
    y: y ?? fitted.slot.y,
  };
  const resolvedColor = color ?? data.color;
  return fitted.profile === "generic" ? (
    <GenericFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={resolvedColor}
      slotId={slot.slotId}
    />
  ) : (
    <ClassicFitText
      fitted={{ ...fitted, slot: positionedSlot }}
      color={resolvedColor}
    />
  );
}
