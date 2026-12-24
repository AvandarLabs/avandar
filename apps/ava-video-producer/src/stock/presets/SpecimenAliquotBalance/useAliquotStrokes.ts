import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type AliquotStrokes = {
  outline: number;
  active: number;
  cap: number;
  lineage: number;
  activeLineage: number;
};

/**
 * The theme's line weights for `AliquotTube`, `ActiveTubeOutline` and
 * `AliquotLineage`, held to what fits between the liquid, the wall of a tube
 * and the figure under it.
 */
export function useAliquotStrokes(): AliquotStrokes {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    outline: Math.min(scales.stroke(stroke.default), 6),
    active: Math.min(scales.stroke(stroke.emphasis), 8),
    cap: Math.min(scales.stroke(stroke.heavy + stroke.emphasis), 12),
    lineage: Math.min(scales.stroke(stroke.hairline), 3),
    activeLineage: Math.min(scales.stroke(stroke.emphasis), 6),
  };
}
