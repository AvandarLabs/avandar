import { getTextBoundsFromRun } from "../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import type { WrappedTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Measured local line endpoints for `CitationUnderline`. */
export type CitationUnderlineGeometry = {
  x1: number;
  x2: number;
  y: number;
};

/**
 * Resolves the first-line underline geometry from a checked selected-source
 * excerpt slot for `CitationUnderline` and `getProvenanceSourceSlots`.
 *
 * Classic roles retain their frozen conservative width clamp; generic roles
 * derive exact local endpoints from the checked wrapped first line.
 */
export function getCitationUnderlineGeometry(
  slot: Readonly<WrappedTextSlot>,
): CitationUnderlineGeometry {
  const measured = getStockTextLayoutFromSlot(slot);
  if (!measured.ok) {
    const issue = measured.issues[0];
    throw new Error(
      issue.message ??
        `Text slot ${issue.item}/${issue.slotId}: ${issue.reason}`,
    );
  }
  const underlineY = slot.y + 4;
  if (measured.value.profile === "classic") {
    const firstLine = measured.value.lines[0] ?? "";
    const width = Math.min(
      slot.width,
      getConservativeWidthFromText({ text: firstLine, fontSize: 14 as const }),
    );
    return { x1: slot.x, x2: slot.x + width, y: underlineY };
  }
  const firstLine = measured.value.layout.lines[0];
  if (!firstLine || firstLine.run.graphemes.length === 0) {
    return { x1: slot.x, x2: slot.x, y: underlineY };
  }
  const bounds = getTextBoundsFromRun({
    run: firstLine.run,
    anchor: slot.anchor ?? "start",
    baseline: slot.y,
  });
  return { x1: slot.x, x2: slot.x + bounds.xMax, y: underlineY };
}
