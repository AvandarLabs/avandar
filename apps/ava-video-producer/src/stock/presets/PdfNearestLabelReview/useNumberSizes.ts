import { getRoomySizes } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** The sizes of the theme for a number that is to be read first. */
export function useNumberSizes(): FitTextSize[] {
  return getRoomySizes(GraphicThemeHooks.useGraphicFontSize("6xl"));
}
