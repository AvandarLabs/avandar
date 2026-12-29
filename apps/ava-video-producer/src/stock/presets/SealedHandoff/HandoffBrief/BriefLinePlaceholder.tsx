import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

/** The widest stroke that keeps the two apart. */
const MAX_STROKE_WIDTH = 8;

type Props = { y: number };

/** Unlabelled strokes standing in for one line of the brief. */
export function BriefLinePlaceholder({ y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyShape
      shape={{
        kind: "path",
        d: `M36 ${y} h448 M36 ${y + 14} h336`,
      }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={Math.min(
        scales.stroke(tokens.stroke.emphasis),
        MAX_STROKE_WIDTH,
      )}
    />
  );
}
