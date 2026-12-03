import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { ClassicFitText } from "../../primitives/FitText/ClassicFitText";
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
  classicWidth?: number;
  color?: string;
};

function _getClassicLines(
  slot: Readonly<CheckedWrappedTextSlotContext>,
  defaultLines: readonly string[],
  width: number,
): readonly string[] {
  return width === slot.width
    ? defaultLines
    : ClassicTextMetrics.wrapStockText({
        text: slot.text,
        width,
        fontSize: getFitTextSizeFromSlot(slot),
        maxLines: slot.maxLines,
        breakLongWords: slot.breakLongWords,
        normalizeWhitespace: slot.normalizeWhitespace,
      });
}

function _fitSlotLayout(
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
 * Paints one checked `dashboard-slot-assembly` label at its live coordinates,
 * retaining Classic interpolated panel widths while painting preflight lines
 * under generic faces.
 */
export function DashboardCheckedLabel({
  slotId,
  x,
  y,
  classicWidth,
  color,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(slotId);
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const resolvedColor = color ?? data.color;
  const fitted = _fitSlotLayout(slot, data);
  const liveX = x ?? slot.x;
  const liveY = y ?? slot.y;
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={{ ...fitted, slot: { ...fitted.slot, x: liveX, y: liveY } }}
        color={resolvedColor}
        slotId={slot.slotId}
      />
    );
  }
  const width = classicWidth ?? slot.width;
  const lines = _getClassicLines(slot, fitted.lines, width);
  return (
    <ClassicFitText
      fitted={{
        ...fitted,
        lines,
        slot: { ...fitted.slot, x: liveX, y: liveY, width },
      }}
      color={resolvedColor}
    />
  );
}
