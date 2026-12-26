import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

/**
 * Shares the rounded outline with PublishedSnapshotFrame, SnapshotHeadings,
 * SnapshotHeading, and SnapshotCellText.
 */
export function usePublishedSnapshotBox(): TextFitContainer {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return {
    left: 500,
    top: 142,
    width: 416,
    height: 402,
    radius: scales.corner(tokens.corner.cell),
    stroke: 0.5,
  };
}
