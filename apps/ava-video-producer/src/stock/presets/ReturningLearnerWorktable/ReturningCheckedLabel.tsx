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
  text?: string;
  x?: number;
  y?: number;
  color?: string;
};

function _fitCheckedSlot(
  slot: Readonly<CheckedWrappedTextSlotContext>,
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"],
  activeText: string,
): ReturnType<typeof getFittedStockTextLayout> {
  return getFittedStockTextLayout({
    role,
    slotContext:
      activeText === slot.text ? slot : { ...slot, text: activeText },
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
}

/**
 * Paints one checked `returning-learner-worktable` label at static, live-text,
 * or translated coordinates while keeping Classic SVG markup byte-identical.
 */
export function ReturningCheckedLabel({
  slotId,
  text,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const activeText = text ?? slot.text;
  const slotContext = text === undefined ? slot : { ...slot, text: activeText };
  if (x === undefined && y === undefined) {
    return (
      <FitText
        slotContext={slotContext}
        text={activeText}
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
  const fitted = _fitCheckedSlot(slot, data, activeText);
  const positioned = {
    ...fitted,
    slot: { ...fitted.slot, x: x ?? fitted.slot.x, y: y ?? fitted.slot.y },
  };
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
