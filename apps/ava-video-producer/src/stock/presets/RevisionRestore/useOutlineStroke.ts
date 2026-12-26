import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LINE_STRAY } from "./revisionLayoutHelpers";

/**
 * Width of the outline that travels from a card to the document, and how far
 * its ink reaches from the edge it lies on. Text beside such an edge keeps
 * out of that reach.
 */
export function useOutlineStroke(): { width: number; reach: number } {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const width = scales.stroke(tokens.stroke.emphasis);
  return { width, reach: width / 2 + LINE_STRAY };
}
