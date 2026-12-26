import { STOCK_LOOP_FRAMES } from "../../../registry/legacyStockEntry";
import { useTextFitCollector } from "../../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSourceSheetGeometryFromSelectionAndFrame } from "../getSourceSheetGeometryFromSelectionAndFrame";
import type { SourceCopySheet } from "./getSourceCopyBounds";

type Options = Parameters<
  typeof getSourceSheetGeometryFromSelectionAndFrame
>[0];
type Pose = ReturnType<typeof getSourceSheetGeometryFromSelectionAndFrame>;

/**
 * Provides the current sheet for ProvenanceSource to paint and the poses
 * its upright copy must fit. Preflight includes every frame of the travel.
 */
export function useSourceCopySheet(options: Readonly<Options>): {
  pose: Pose;
  sheet: SourceCopySheet;
} {
  const collector = useTextFitCollector();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const pose = getSourceSheetGeometryFromSelectionAndFrame(options);
  const poses = collector
    ? Array.from({ length: STOCK_LOOP_FRAMES }, (_, frame) => {
        return getSourceSheetGeometryFromSelectionAndFrame({
          ...options,
          frame,
        });
      })
    : [pose];
  return {
    pose,
    sheet: { width: 400, height: pose.height, radius: scales.corner(3), poses },
  };
}
