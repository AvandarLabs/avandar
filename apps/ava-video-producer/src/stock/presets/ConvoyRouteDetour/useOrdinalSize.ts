import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CONVOY_ROOMS } from "./useConvoyTypes";

/** What is left between the caption and a number under it. */
const GAP = 2;
/** The height of a digit as a share of its size, in the tallest font. */
const DIGIT_HEIGHT = 0.73;
/** The tallest number that fits between the caption and its own baseline. */
const LARGEST =
  (CONVOY_ROOMS.rail.y - CONVOY_ROOMS.caption.bottom - GAP) / DIGIT_HEIGHT;

/**
 * The size of the numbers of the three places, the same on the map and in the
 * legend. It is the theme's, as far as the legend has room for it. Read by
 * `ConvoyOrdinal` and `ConvoyLandmarks`.
 */
export function useOrdinalSize(): number {
  const { fontSize } = GraphicThemeHooks.useGraphicTokens().text.graphic.value;
  return Math.min(fontSize, LARGEST);
}
