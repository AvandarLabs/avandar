import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitHint } from "../../textFit/textFit.types";

/** Certifies travel for moving labels and checks the outline they sit on. */
export function useTransferLabelGeometry(
  isMoving: boolean,
): Pick<TextFitHint, "unsupportedGeometry" | "unsupportedGeometryField"> {
  const theme = GraphicThemeHooks.useGraphicTheme();
  if (theme.semantic.sketch.box.roughness) {
    return { unsupportedGeometry: "rough-box" };
  }
  // Packing, folio travel, opening and placement all use the travel curve.
  const motion = isMoving
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["travel"],
        neighbors: [],
      })
    : undefined;
  return {
    unsupportedGeometry: motion?.unsupportedGeometry,
    unsupportedGeometryField: motion?.unsupportedGeometryField,
  };
}
