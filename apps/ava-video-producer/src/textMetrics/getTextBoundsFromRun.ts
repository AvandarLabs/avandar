import { getBoundsFromEdges } from "./getBoundsFromEdges";
import type { TextBounds, TextRun } from "./textMetrics.types";

/**
 * Positions conservative measured bounds for SVG anchors and pixel baselines.
 */
export function getTextBoundsFromRun({
  run,
  anchor,
  baseline,
}: Readonly<{
  run: Readonly<TextRun>;
  anchor: "start" | "middle" | "end";
  baseline: number;
}>): TextBounds {
  if (!run.graphemes.length) {
    return getBoundsFromEdges({ xMin: 0, xMax: 0, yMin: 0, yMax: 0 });
  }
  const offset =
    anchor === "middle"
      ? -run.advance / 2
      : anchor === "end"
        ? -run.advance
        : 0;
  return getBoundsFromEdges({
    xMin: Math.min(0, run.advance, run.inkBounds?.xMin ?? 0) + offset,
    xMax: Math.max(0, run.advance, run.inkBounds?.xMax ?? 0) + offset,
    yMin: (run.inkBounds?.yMin ?? 0) + baseline,
    yMax: (run.inkBounds?.yMax ?? 0) + baseline,
    round: true,
  });
}
