import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getSnapshotRowHeight,
  SNAPSHOT_CARD,
  SNAPSHOT_TOP,
} from "./snapshotLayoutHelpers";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./PublicationSnapshotSlice.schema";

/** The heaviest outline that leaves the words of a cell their distance. */
const HEAVIEST = 2.5;

/** The weight of the outlines of cells, card and lines. */
export function useSnapshotStroke(
  weight: "hairline" | "default" | "emphasis",
): number {
  return Math.min(useCappedStroke(weight), HEAVIEST);
}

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
