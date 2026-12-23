import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DESTINATION, MERGE, SOURCE_WIDTH } from "./SourceMerge.constants";
import { useMergeHub } from "./useMergeHub";
import { useMergeLines } from "./useMergeLines";

/** Where the cards stand, and the painted edges the lines run between. */
export type MergeLayout = Readonly<{
  /** Distance from the canvas edges to the cards and the caption. */
  margin: number;
  /** Right edge of a source card, outline included. */
  sourceEdge: number;
  /** From the hub's center to its painted edge, rim included. */
  hubReach: number;
  /** Left side of the destination card. */
  destinationX: number;
  /** Left edge of the destination card, outline included. */
  destinationEdge: number;
}>;

/** The least bare canvas a line crosses on either side of the hub. */
const SHORTEST_RUN = 40;

/**
 * The horizontal layout of `SourceMerge`. The hub stays in its place, so a
 * graphic margin that would push the cards over it stops where both lines
 * still have a run to cross, and one too narrow for the cards' outlines stops
 * where those are still on the canvas. Lines start and end on painted edges,
 * which keeps the first and the last of them in sight under any outline.
 */
export function useMergeLayout(): MergeLayout {
  const { layout } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const lines = useMergeLines();
  const { reach: hubReach } = useMergeHub();
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const sourceReach = SOURCE_WIDTH + lines.card / 2;
  // The destination's outline is the wider one: a source card's is limited.
  const narrowestMargin = scales.stroke(panel.strokeWidth) / 2;
  const destinationReach = DESTINATION.width + narrowestMargin;
  const widestMargin = Math.min(
    MERGE.x - hubReach - SHORTEST_RUN - sourceReach,
    GRAPHIC_WIDTH - destinationReach - SHORTEST_RUN - MERGE.x - hubReach,
  );
  const margin = Math.min(
    Math.max(layout.graphic.margin, narrowestMargin),
    widestMargin,
  );
  return {
    margin,
    sourceEdge: margin + sourceReach,
    hubReach,
    destinationX: GRAPHIC_WIDTH - margin - DESTINATION.width,
    destinationEdge: GRAPHIC_WIDTH - margin - destinationReach,
  };
}
