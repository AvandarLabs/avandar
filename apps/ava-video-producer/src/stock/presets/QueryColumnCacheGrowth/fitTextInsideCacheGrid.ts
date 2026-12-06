import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { withContainer } from "../../textFit/textFitSlotHelpers";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer } from "../../textFit/textFit.types";

/** Fits a grid label inside its cell and the rounded table enclosure. */
export function fitTextInsideCacheGrid<Slot extends TextSlot>(
  slot: Slot,
  table: TextFitContainer | undefined,
): Slot {
  if (!table || VIDEO_FONT_REGISTRY[slot.role.fontId].source !== "curated") {
    return slot;
  }
  const enclosed = withContainer({ slot, container: table });
  return {
    ...enclosed,
    availableBounds: getIntersectedStockBounds(
      enclosed.availableBounds ?? STOCK_TEXT_CANVAS,
      slot.availableBounds ?? STOCK_TEXT_CANVAS,
    ),
  };
}
