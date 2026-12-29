import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { x: number; y: number; occupied: boolean };

/** The socket's ring, using neutral paint whenever it is empty. */
export function SocketRing({ x, y, occupied }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: 32 }}
      profile={tokens.sketch.shape}
      fill={tokens.color.surface}
      stroke={occupied ? tokens.color.accentAlt : tokens.color.line}
      strokeWidth={Math.min(8, scales.stroke(tokens.stroke.emphasis))}
    />
  );
}
