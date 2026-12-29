import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FEET } from "../shopLayout/shopLayout.constants";
import type { ReactNode } from "react";

type Props = { cx: number; r: number; stroke: string };

/** A wheel that stands on the floor. */
export function CarrierWheel({ cx, r, stroke }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{ kind: "circle", cx, cy: FEET + 2 - r, r }}
      profile={tokens.sketch.shape}
      fill="none"
      stroke={stroke}
      strokeWidth={Math.min(3, scales.stroke(tokens.stroke.emphasis))}
    />
  );
}
