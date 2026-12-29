import { buildMotionCurveMessageFromSlot } from "./buildMotionCurveMessageFromSlot/buildMotionCurveMessageFromSlot";
import type { TextIssue } from "../../../textMetrics/textMetrics.types";
import type { TextSlot, TextSlotIssue } from "./stockTextLayout.types";

/**
 * Adds authored slot identity and available dimensions to a pure issue. A
 * motion-curve refusal with no message of its own names the curve.
 */
export function getTextSlotIssue(
  slot: TextSlot,
  issue: Readonly<TextIssue>,
  message?: string,
): TextSlotIssue {
  const issueMessage =
    message ??
    (issue.reason === "unsupported-geometry"
      ? buildMotionCurveMessageFromSlot(slot)
      : undefined);
  return {
    ...issue,
    item: slot.item,
    slotId: slot.slotId,
    fieldPath: slot.fieldPath,
    tokenPath: slot.tokenPath,
    fontId: issue.fontId ?? slot.role.fontId,
    instanceId: issue.instanceId ?? String(slot.role.fontWeight),
    availableWidth: slot.width,
    availableHeight: slot.height,
    availableLines: slot.policy === "single-line" ? 1 : slot.maxLines,
    ...(issueMessage ? { message: issueMessage } : {}),
    ...(slot.unsupportedNeighbors
      ? { relatedSlots: slot.unsupportedNeighbors }
      : {}),
  };
}
