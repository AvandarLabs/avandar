import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { WrappedTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Stroked per-line paint bounds in authored viewBox coordinates. */
export type StockSlotLineBox = Readonly<{
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}>;

/**
 * Measures every non-empty stroked line box of a wrapped stock text slot
 * without enforcing `availableBounds` or unsupported geometry diagnostics.
 *
 * Use it in stock text slot producers that test 2D per-line overlap against
 * nearby graphics or captions, such as latches, handles, or adjacent badges.
 */
export function getStockSlotLineBounds(
  slot: WrappedTextSlot,
): StockSlotLineBox[] {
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
        anchor: slot.anchor ?? "start",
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
