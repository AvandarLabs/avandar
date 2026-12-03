import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getAreaReferenceGeometry } from "../getAreaGeometry";
import type { Input } from "../ProportionalSymbolArea.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = { input: Input; frame: number; accent: string };

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  input: Options["input"];
  frame: Options["frame"];
  accent: Options["accent"];
  sketch: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["sketch"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  hairline: number;
  reference: ReturnType<typeof getAreaReferenceGeometry>;
  radius: number;
};

/**
 * Returns the reference circle, sketch, and motion values for
 * `AreaLegend`, `AreaReferenceComparison`.
 */
export function useAreaLegendPresentation({
  input,
  frame,
  accent,
}: Readonly<Options>): Presentation {
  const { stroke, sketch } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const hairline = shapes.stroke(stroke.hairline);
  const reference = getAreaReferenceGeometry(input.areaPerUnit);
  const radius = reference.radius;
  return { input, frame, accent, sketch, motion, hairline, reference, radius };
}
