import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { x: number; writing: number };

/** Draws the authored stroke as the proposal writes its value. */
export function OutboxProposalWritePath({
  x,
  writing,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SketchedShape
      shape={{ kind: "path", d: `M${x + 12} 465 h${296 * writing}` }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.highlight}
      strokeWidth={scales.stroke(tokens.stroke.default)}
    />
  );
}
