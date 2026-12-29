import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The resident's place in the row. */
  index: number;
  path: string;
};

/** The resident's hand on their paper while marking and casting. */
export function BallotHand({ index, path }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-ballot-hand={index}>
      <SteadyShape
        shape={{ kind: "path", d: path }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.textMuted}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </g>
  );
}
