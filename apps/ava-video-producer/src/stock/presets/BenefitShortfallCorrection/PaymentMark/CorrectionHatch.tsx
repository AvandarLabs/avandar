import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { x: number; y: number; r: number };

/** Both strokes of the hatch, as shares of the unit's size. */
const HATCH = [
  [-0.56, 0.3, 0.3, -0.56],
  [-0.2, 0.62, 0.62, -0.2],
] as const;

/** The hatch that tells a correction unit from one received first. */
export function CorrectionHatch({ x, y, r }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokes = HATCH.map(([fromX, fromY, toX, toY]) => {
    return `M${x + fromX * r} ${y + fromY * r} L${x + toX * r} ${y + toY * r}`;
  });
  return (
    <SteadyShape
      shape={{ kind: "path", d: strokes.join(" ") }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.ground}
      strokeWidth={Math.min(scales.stroke(tokens.stroke.emphasis), r / 4)}
    />
  );
}
