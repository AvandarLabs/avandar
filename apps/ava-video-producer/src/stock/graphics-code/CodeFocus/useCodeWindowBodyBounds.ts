import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Returns the stroke-inset CodeWindow body below its header divider. */
export function useCodeWindowBodyBounds(): StockTextRectangle {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const window = GraphicThemeHooks.useGraphicProps({
    name: "CodeWindow",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const inset = shapes.stroke(panel.strokeWidth) / 2;
  const top = 164 + shapes.stroke(window.dividerWidth) / 2;
  return {
    x: 70 + inset,
    y: top,
    width: 820 - 2 * inset,
    height: 522 - inset - top,
  };
}
