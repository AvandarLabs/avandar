import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";

/** The theme's type style for the transfer's names, IDs and captions. */
export function useTransferTextRole(): ResolvedTypeStyle {
  return GraphicThemeHooks.useGraphicTheme().semantic.text.graphic.data;
}
