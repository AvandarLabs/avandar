import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getExpectationGlyphGeometry } from "../ExpectationGeometry";
import type { ReactNode } from "react";

type Props = { state: string; y: number; accent: string };

/** A bracket on a mismatch, a tick on a match, or a mark when unobserved. */
export function StateGlyph({ state, y, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-state-glyph={state}>
      <SketchedShape
        shape={{
          kind: "path",
          d: getExpectationGlyphGeometry(state, y).path,
        }}
        profile={tokens.sketch.shape}
        stroke={state === "mismatch" ? tokens.color.highlight : accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        fill="none"
      />
    </g>
  );
}
