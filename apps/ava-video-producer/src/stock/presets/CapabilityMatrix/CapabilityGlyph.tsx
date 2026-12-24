import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./CapabilityMatrix.schema";
import type { ReactNode } from "react";

type State = Input["capabilities"][number]["cells"][number]["state"];
type ColorRole = "positive" | "inactive" | "highlight" | "accentAlt";
const GLYPHS: Record<State, { path: string; color: ColorRole }> = {
  included: { path: "M-7 0 l5 5 10 -12", color: "positive" },
  absent: { path: "M-7 0 H7", color: "inactive" },
  conditional: {
    path: "M0 -8 L8 7 H-8 Z M0 -3 V1 M0 4 V5",
    color: "highlight",
  },
  unknown: {
    path: "M-6 -5 C-6 -12 8 -12 7 -4 C7 0 0 0 0 4 M0 8 V9",
    color: "accentAlt",
  },
};
/** The heaviest line that keeps the four marks apart from each other. */
const HEAVIEST_LINE = 3;
/** Inputs for CapabilityGlyph. */
type Props = { state: State; x: number; y: number };
/**
 * One of four silhouettes for the four states. Hand-drawn themes keep it on its
 * path, clear of its note, its cell and the line films cut the key at.
 */
export function CapabilityGlyph({ state, x, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-state-glyph={state} transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: GLYPHS[state].path }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color[GLYPHS[state].color]}
        strokeWidth={Math.min(
          HEAVIEST_LINE,
          scales.stroke(tokens.stroke.default),
        )}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </g>
  );
}
