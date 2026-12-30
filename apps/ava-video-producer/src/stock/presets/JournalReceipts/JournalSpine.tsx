import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The widest line that stays between the far lane and the example's words. */
const MAX_WIDTH = 6;

/** The line the journal and its lanes stand on. */
export function JournalSpine(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{ kind: "path", d: "M20 546 h788" }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.line}
      strokeWidth={Math.min(scales.stroke(tokens.stroke.emphasis), MAX_WIDTH)}
    />
  );
}
