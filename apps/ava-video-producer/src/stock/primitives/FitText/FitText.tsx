import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ClassicFitText } from "./ClassicFitText";
import { GenericFitText } from "./GenericFitText";
import { type TextBounds, getFittedStockTextLayout } from "./wrapTextToLines";
import type { ReactNode } from "react";
/** Data for Props. */
type PropsResult = {
  x: number;
  y: number;
  color?: string;
  anchor?: "start" | "middle" | "end";
};
type Props = Omit<TextBounds, "role"> & PropsResult;
/**
 * Renders every authored word at one fixed size or fails before drawing.
 * The size is content, validated against measured widths; the family,
 * weight, tracking, colour, and line spacing come from the
 * `text.graphic.data` role. Generic roles paint exact measured source spans;
 * classic roles retain their frozen wrapping and SVG markup.
 */
export function FitText({
  text,
  width,
  fontSize,
  maxLines,
  breakLongWords = false,
  normalizeWhitespace = false,
  x,
  y,
  color,
  anchor = "start",
  slotContext,
}: Readonly<Props>): ReactNode {
  const data = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const fitted = getFittedStockTextLayout({
    role: data,
    slotContext,
    x,
    y,
    anchor,
    text,
    width,
    fontSize,
    maxLines,
    breakLongWords,
    normalizeWhitespace,
  });
  if (fitted.profile === "generic") {
    return (
      <GenericFitText
        fitted={fitted}
        color={color ?? data.color}
        slotId={slotContext?.slotId}
      />
    );
  }
  return <ClassicFitText fitted={fitted} color={color ?? data.color} />;
}
