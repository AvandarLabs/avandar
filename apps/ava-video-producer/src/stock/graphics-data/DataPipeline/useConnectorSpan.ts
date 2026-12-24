import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STAGE_SPACING } from "./DataPipeline.constants";
import { STAGE_WIDTH } from "./PipelineStage/PipelineStage.constants";

/**
 * Least distance between a connector and the box of a card. Films cut the last
 * card out along a line one unit outside its box.
 */
const CARD_CLEARANCE = 1;
/** Width of the gap between two neighboring cards. */
const GAP = STAGE_SPACING - STAGE_WIDTH;

/**
 * The stretch between the painted edges of two neighboring cards, at the height
 * of their connector. `PipelineConnector` draws it and `PipelineMarker` travels
 * it, so the marker always leaves and meets the cards where the line does.
 */
export function useConnectorSpan(
  stageX: number,
): Readonly<{ left: number; right: number }> {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const outline = Math.min(GAP / 3, scales.stroke(panel.strokeWidth) / 2);
  const inset = Math.max(CARD_CLEARANCE, outline);
  return {
    left: stageX + STAGE_WIDTH + inset,
    right: stageX + STAGE_SPACING - inset,
  };
}
