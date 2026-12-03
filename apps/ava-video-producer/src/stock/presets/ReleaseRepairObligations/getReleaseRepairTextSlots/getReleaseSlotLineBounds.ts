import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Stroked per-line paint bounds in authored viewBox coordinates. */
export type ReleaseSlotLineBox = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}>;

/**
 * Measures every non-empty stroked line box of a wrapped release slot without
 * enforcing `availableBounds` or unsupported geometry diagnostics.
 *
 * Called by `getReleaseCaptionSlots` and `getReleaseArtifactMarkClearance` to
 * test 2D line intersections against brackets, bays, connectors, and marks.
 */
export function getReleaseSlotLineBounds(
  slot: WrappedTextSlot,
): ReleaseSlotLineBox[] {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return [];
  }
  const firstBaseline = measured.value.layout.lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  return measured.value.layout.lines
    .filter((line) => {
      return line.run.graphemes.length > 0;
    })
    .map((line) => {
      const bounds = getTextBoundsFromRun({
        run: line.run,
        anchor: "start",
        baseline: slot.y + line.baseline - firstBaseline,
      });
      return {
        xMin: slot.x + bounds.xMin - textStroke,
        xMax: slot.x + bounds.xMax + textStroke,
        yMin: bounds.yMin - textStroke,
        yMax: bounds.yMax + textStroke,
      };
    });
}
