import type { TextFitContainer } from "../../textFit/textFit.types";

/**
 * The corner of the requester, cache, and origin panels before the corner
 * style scales it.
 */
export const PANEL_CORNER = 16;

/** The cache panel outline that contains its persistent shelf labels. */
export function getCacheShelfBox(radius: number): TextFitContainer {
  return { left: 410, top: 185, width: 510, height: 160, radius, stroke: 0.5 };
}
