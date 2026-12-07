import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  COMPARTMENT_HALF_STROKE,
  DETAIL_WINDOW_TOP,
  PARENT_COMPARTMENT_SETTLED_HEIGHT,
  PARENT_COMPARTMENT_TOP,
} from "./DrillCompartmentGeometry.constants";
import { DrillTiming } from "./DrillTiming";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./NestedDrilldownWindow.schema";

/**
 * Returns the band between settled frames for `DrillDetailHeading` and
 * `DrillSecondSelection`.
 */
export function useDrillDetailHeaderBounds(
  selectionStyle: Input["selectionStyle"],
): StockTextRectangle {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const selectionStroke =
    selectionStyle === "inset-frame"
      ? DrillTiming.INSET_STROKE
      : tokens.stroke.default;
  const top =
    PARENT_COMPARTMENT_TOP +
    PARENT_COMPARTMENT_SETTLED_HEIGHT +
    COMPARTMENT_HALF_STROKE;
  const bottom =
    DETAIL_WINDOW_TOP -
    Math.max(COMPARTMENT_HALF_STROKE, scales.stroke(selectionStroke) / 2);
  return {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - top),
  };
}
