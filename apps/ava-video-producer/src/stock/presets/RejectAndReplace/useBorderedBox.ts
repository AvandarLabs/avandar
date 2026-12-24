import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Box = { x: number; y: number; width: number; height: number; rx: number };

/** The widest border that leaves a card's words their room. */
const MAX_BORDER = 4;

/**
 * A box with the theme's own border. A wider border grows inward, so the box
 * keeps its place and whatever touches it still does.
 */
export function useBorderedBox({
  x,
  y,
  width,
  height,
  rx,
}: Readonly<Box>): Box & { strokeWidth: number } {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(MAX_BORDER, scales.stroke(stroke.hairline));
  // The outer edge of a border of 1 stands half a unit outside the box.
  const inset = (strokeWidth - 1) / 2;
  return {
    x: x + inset,
    y: y + inset,
    width: width - 2 * inset,
    height: height - 2 * inset,
    rx: Math.max(0, rx - inset),
    strokeWidth,
  };
}
