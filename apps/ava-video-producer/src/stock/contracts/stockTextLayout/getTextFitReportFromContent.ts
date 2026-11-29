import { getStockTextLayoutFromSlot } from "./getStockTextLayoutFromSlot";
import type {
  StockTextLayout,
  TextFitReport,
  TextSlot,
  TextSlotIssue,
} from "./stockTextLayout.types";

function _getInvalidSlotIdentityIssue(
  slot: TextSlot,
  item: string,
): TextSlotIssue {
  return {
    item: slot.item,
    slotId: slot.slotId,
    fieldPath: slot.fieldPath,
    tokenPath: slot.tokenPath,
    fontId: slot.role.fontId,
    instanceId: String(slot.role.fontWeight),
    reason: "invalid-input",
    field: slot.item !== item ? "item" : "slotId",
    availableWidth: slot.width,
    availableHeight: slot.height,
    availableLines: slot.policy === "single-line" ? 1 : slot.maxLines,
  };
}

/**
 * Measures a producer's declared slots without mounting or discovering React
 * content. Producers supply effective resolved roles from their scoped theme.
 * Slot ids must be unique within the item and remain stable across frames.
 */
export function getTextFitReportFromContent({
  item,
  revision,
  slots,
}: Readonly<{
  item: string;
  revision: string | number;
  slots: readonly TextSlot[];
}>): TextFitReport {
  const entries: Array<[string, StockTextLayout]> = [];
  const slotIds = new Set<string>();
  const issues: TextSlotIssue[] = [];
  slots.forEach((slot) => {
    if (slotIds.has(slot.slotId) || slot.item !== item) {
      issues.push(_getInvalidSlotIdentityIssue(slot, item));
      return;
    }
    slotIds.add(slot.slotId);
    const result = getStockTextLayoutFromSlot(slot);
    if (result.ok) {
      entries.push([slot.slotId, result.value]);
    } else {
      issues.push(...result.issues);
    }
  });
  return {
    item,
    revision,
    ok: issues.length === 0,
    layouts: Object.fromEntries(entries),
    issues,
  };
}
