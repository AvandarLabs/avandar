import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import {
  MINIMUM_COUNT_ITEM,
  getLocalCellOrigin,
  getPublicTileOrigin,
} from "../MinimumCountMapSuppressionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

function _createLocalCellSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return input.cells.flatMap((cell, index) => {
    const origin = getLocalCellOrigin(index);
    const labelSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        MINIMUM_COUNT_ITEM,
        ["cells", index, "label"],
        cell.label,
        origin.x + 12,
        origin.y + 20,
        146,
        12,
        3,
      ),
      slotId: `cells.${index}.local.label`,
    };
    if (!input.showLocalCounts || cell.count === null) {
      return [labelSlot];
    }
    const countSlot: WrappedTextSlot = {
      item: MINIMUM_COUNT_ITEM,
      slotId: `cells.${index}.local.count`,
      fieldPath: ["cells", index, "count"],
      tokenPath: "text.graphic.data",
      text: String(cell.count),
      role: theme.semantic.text.graphic.data,
      x: origin.x + 85,
      y: origin.y + 78,
      width: 80,
      fontSize: 20,
      maxLines: 1,
      anchor: "middle",
      normalizeWhitespace: false,
      breakLongWords: false,
      availableBounds: STOCK_TEXT_CANVAS,
    };
    return [labelSlot, countSlot];
  });
}

/**
 * Declares local aggregate cell labels/counts and public release tile labels
 * before directional text-to-text clearance.
 */
export function getMinimumCountCellSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  const publicLabels = makePublicCellsFromInput(input).map((cell) => {
    const origin = getPublicTileOrigin(cell.index);
    return {
      ...getStockLabelSlot(
        theme,
        MINIMUM_COUNT_ITEM,
        ["cells", cell.index, "label"],
        cell.label,
        origin.x + 12,
        origin.y + 20,
        146,
        12,
        3,
      ),
      slotId: `cells.${cell.index}.public.label`,
    };
  });
  return [..._createLocalCellSlots(input, theme), ...publicLabels];
}
