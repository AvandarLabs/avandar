import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DrillTiming } from "./DrillTiming";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./NestedDrilldownWindow.schema";

/** Returns the heading band between the settled parent and detail frames. */
export function useDrillDetailHeaderBounds(
  selectionStyle: Input["selectionStyle"],
): StockTextRectangle {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const selectionStroke =
    selectionStyle === "inset-frame"
      ? DrillTiming.INSET_STROKE
      : tokens.stroke.default;
  const top = 236.5;
  const bottom = 294 - Math.max(0.5, scales.stroke(selectionStroke) / 2);
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - top),
  };
}
