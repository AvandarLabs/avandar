import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** Renders the shared ground baseline across the service access scene. */
export function ChosenServiceAccessGroundLine(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SketchedShape
      shape={{ kind: "path", d: "M50 356 H860" }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={tokens.color.line}
      strokeWidth={scales.stroke(tokens.stroke.default)}
    />
  );
}
