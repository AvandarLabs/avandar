import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../../contracts/stockTextLayout/stockTextLayout.types";

export {
  STOCK_TEXT_CANVAS as GEOSPATIAL_CANVAS,
  getStockLabelSlot as getGeospatialLabelSlot,
  getStockRawSlot as getGeospatialRawSlot,
  getStockTextSlot as getGeospatialTextSlot,
  getStockRawTextSlot as getGeospatialRawTextSlot,
  getStockTextPaint as getGeospatialTextPaint,
  withStockTextClearance as withGeospatialTextClearance,
  type StockTextNeighbors as GeospatialTextNeighbors,
} from "../../primitives/stockTextSlots";

/** Supplies a smooth circle interior with outline clearance for text. */
export function getGeospatialCircleRegion(
  theme: ResolvedVideoTheme,
  x: number,
  y: number,
  radius: number,
): StockTextRectangle {
  const inset =
    (radius -
      (theme.semantic.stroke.hairline * theme.semantic.stroke.scale) / 2) /
    Math.SQRT2;
  return { x: x - inset, y: y - inset, width: inset * 2, height: inset * 2 };
}
