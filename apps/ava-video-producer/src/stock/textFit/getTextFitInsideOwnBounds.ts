import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextSlotIssue } from "../contracts/stockTextLayout/getTextSlotIssue";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import type {
  StockTextLayout,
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

function _getClassicBoundsIssues(
  layout: StockTextLayout & { profile: "classic" },
) {
  const { slot, width, lines, style } = layout;
  const { x, y, anchor = "start", availableBounds = STOCK_TEXT_CANVAS } = slot;
  const isUnbounded =
    slot.policy === "single-line" &&
    slot.classicValidation?.policy === "unbounded";
  if (!lines.length || isUnbounded) {
    return [];
  }
  const left =
    x - (anchor === "middle" ? width / 2 : anchor === "end" ? width : 0);
  const bottom = y + (lines.length - 1) * style.lineHeight;
  const issues = [];
  if (
    left < availableBounds.x ||
    left + width > availableBounds.x + availableBounds.width
  ) {
    issues.push(
      getTextSlotIssue(slot, {
        reason: "word-overflow",
        field: "availableBounds",
        requiredWidth: width,
        available: availableBounds.width,
      }),
    );
  }
  if (
    y < availableBounds.y ||
    bottom > availableBounds.y + availableBounds.height
  ) {
    issues.push(
      getTextSlotIssue(slot, {
        reason: "height-overflow",
        field: "availableBounds",
        requiredHeight: bottom - y,
        available: availableBounds.height,
      }),
    );
  }
  return issues;
}

/**
 * Checks a run against its local box (if present) and the stock canvas.
 * Classic checks frozen widths and line baselines for bounded runs.
 * Curated roles check ink.
 */
export function getTextFitInsideOwnBounds(
  slot: TextSlot,
): StockTextLayoutResult {
  const measured = getStockTextLayoutFromSlot(_getCanvasClippedSlot(slot));
  if (!measured.ok || measured.value.profile !== "classic") {
    return measured;
  }
  const issues = _getClassicBoundsIssues(measured.value);
  return issues.length ? { ok: false, issues } : measured;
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
