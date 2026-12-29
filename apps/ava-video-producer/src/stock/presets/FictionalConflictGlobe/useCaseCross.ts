import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import type { ComponentProps } from "react";

/**
 * The cross of one case, exactly at its place on the globe. `CaseMark` draws
 * it for every case in view, and `CaseAccent` once more over one of them.
 */
export function useCaseCross({
  x,
  y,
}: Readonly<{
  x: number;
  y: number;
}>): Omit<ComponentProps<typeof SteadyShape>, "stroke" | "strokeWidth"> & {
  strokeWidth: number;
} {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    shape: {
      kind: "path",
      d: `M${x - 7} ${y - 7} L${x + 7} ${y + 7} M${x + 7} ${y - 7} L${x - 7} ${y + 7}`,
    },
    profile: tokens.sketch.shape,
    strokeLinecap: "round",
    strokeWidth: Math.min(scales.stroke(tokens.stroke.emphasis), 4),
  };
}
