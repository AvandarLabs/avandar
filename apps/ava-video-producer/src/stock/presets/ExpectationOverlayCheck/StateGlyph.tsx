import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESULT } from "./stationLayout.constants";
import type { CaseState } from "./getCaseState";
import type { ReactNode } from "react";

type Props = {
  state: CaseState;
  /** The middle of the mark. */
  y: number;
  accent: string;
};

/** The marks in their own units, from the left end of the middle. */
const PATHS: Record<CaseState, string> = {
  match: "M0 0 L5 5 L15 -7",
  mismatch: "M0 -3.5 H15 M0 3.5 H15 M4 8 L11 -8",
  unobserved: "M0 0 H15",
};

/** A tick, a sign for "not equal", or a short line where nobody looked. */
export function StateGlyph({ state, y, accent }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const colors = {
    match: accent,
    mismatch: color.highlight,
    unobserved: quiet,
  };
  return (
    <g data-state-glyph={state} transform={`translate(${RESULT.markX} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: PATHS[state] }}
        profile={sketch.shape}
        stroke={colors[state]}
        strokeWidth={strokeWidth}
        fill="none"
      />
    </g>
  );
}
