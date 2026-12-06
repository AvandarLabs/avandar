import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import type {
  StockTextLayoutResult,
  TextSlot,
  TextSlotIssue,
} from "../contracts/stockTextLayout/stockTextLayout.types";

function _getCanvasClippedSlot(slot: TextSlot): TextSlot {
  const bounds = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const x = Math.max(bounds.x, 0);
  const y = Math.max(bounds.y, 0);
  return {
    ...slot,
    availableBounds: {
      x,
      y,
      width: Math.min(bounds.x + bounds.width, STOCK_TEXT_CANVAS.width) - x,
      height: Math.min(bounds.y + bounds.height, STOCK_TEXT_CANVAS.height) - y,
    },
  };
}

/**
 * Resolves the authored text budget for preflight and drawing.
 * Classic uses its layout rules. Curated ink also fits the local box and
 * stock canvas.
 */
export function getTextFitInsideOwnBounds(
  slot: TextSlot,
): StockTextLayoutResult {
  return getStockTextLayoutFromSlot(_getCanvasClippedSlot(slot));
}

/** Adds authored fields and issue details to own-bounds drawing errors. */
export function buildOwnBoundsIssuesMessage(
  issues: readonly TextSlotIssue[],
): string {
  return issues
    .map(({ item, slotId, reason, fieldPath, message }) => {
      const field = fieldPath.join(".");
      const fieldDetail = field && field !== slotId ? ` (field ${field})` : "";
      const issueDetail = message ? `: ${message}` : "";
      return `${item}/${slotId}: ${reason}${fieldDetail}${issueDetail}`;
    })
    .join("\n");
}
