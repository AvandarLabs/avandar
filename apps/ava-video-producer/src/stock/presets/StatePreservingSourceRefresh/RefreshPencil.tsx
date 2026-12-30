import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  /** The tip of the pencil. */
  x: number;
  y: number;
};

/** The heaviest line that still leaves the shape of a pencil. */
const HEAVIEST = 3;

/** The sign of a write, at the count and at every case it counts. */
export function RefreshPencil({ x, y }: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${x} ${y} l12 -12 l5 5 l-12 12 l-7 2 Z` }}
      profile={sketch.shape}
      stroke={color.accentAlt}
      strokeWidth={Math.min(scales.stroke(stroke.default), HEAVIEST)}
    />
  );
}
