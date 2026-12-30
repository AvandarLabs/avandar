import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

/**
 * Refuses text on a hand-drawn card or cover, whose edge can wander over the
 * letters. No theme's travel curve can carry a label out of place, because
 * every move of the transfer stays between its two ends.
 */
export function useTransferLabelGeometry(): Pick<
  TextFitHint,
  "unsupportedGeometry"
> {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return {
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-box"
      : undefined,
  };
}
