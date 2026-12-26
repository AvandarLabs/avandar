import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSnapshotRowHeight,
  SNAPSHOT_CARD,
  SNAPSHOT_TOP,
} from "./snapshotLayoutHelpers";
import { useSnapshotStroke } from "./useSnapshotStroke";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PublicationSnapshotSlice.schema";

/** The published card, closed under its last row, for its paint and words. */
export function usePublishedSnapshotBox(
  input: Readonly<Input>,
): TextFitContainer {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const stroke = useSnapshotStroke("default");
  const { left, top, width, inset } = SNAPSHOT_CARD;
  const rows = input.selection.rowIds.length * getSnapshotRowHeight(input);
  return {
    left,
    top,
    width,
    height: SNAPSHOT_TOP + rows + inset - top,
    radius: scales.corner(corner.cell),
    stroke: stroke / 2,
  };
}
