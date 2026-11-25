import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOX_HALF_STROKE,
  createDrillNeighbor,
  getDrillSelectionHalfStroke,
  getDrillSlotDiagnostic,
  NESTED_DRILLDOWN_ITEM,
  PARENT_END_HEIGHT,
  PARENT_Y,
  WINDOW_Y,
} from "../NestedDrilldownTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../NestedDrilldownWindow.schema";

function _buildDetailHeaderSlot(
  theme: ResolvedVideoTheme,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  width: number,
  maxLines: number,
  bounds: Readonly<StockTextRectangle>,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      NESTED_DRILLDOWN_ITEM,
      fieldPath,
      text,
      x,
      270,
      width,
      14,
      maxLines,
    ),
    availableBounds: bounds,
    ...getDrillSlotDiagnostic({
      theme,
      boxNeighbor: createDrillNeighbor("detailWindow.frame", "sketch.box"),
      includeReveal: true,
    }),
  };
}

/**
 * Declares `labels.detail` and optional `dimensions.1` slots for
 * `getNestedDrilldownTextSlots`.
 */
export function getDrillDetailHeaderSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const top = PARENT_Y + PARENT_END_HEIGHT + BOX_HALF_STROKE;
  const bottom = WINDOW_Y - getDrillSelectionHalfStroke(input, theme);
  const bounds: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x,
    y: top,
    width: STOCK_TEXT_CANVAS.width,
    height: Math.max(0.01, bottom - top),
  };
  const detailSlot = _buildDetailHeaderSlot(
    theme,
    ["labels", "detail"],
    input.labels.detail,
    44,
    420,
    2,
    bounds,
  );
  if (input.selectionPath.length < 2) {
    return [detailSlot];
  }
  return [
    detailSlot,
    _buildDetailHeaderSlot(
      theme,
      ["dimensions", 1],
      input.dimensions[1],
      500,
      416,
      1,
      bounds,
    ),
  ];
}
