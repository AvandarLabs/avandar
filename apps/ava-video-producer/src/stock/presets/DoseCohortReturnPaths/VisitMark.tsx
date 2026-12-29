import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { VisitState } from "./visitStateHelpers";
import type { ReactNode } from "react";

type Props = {
  state: VisitState;
  x: number;
  y: number;
  color: string;
  /** Room around the line, for a mask that keeps the mark clear. */
  halo?: number;
};

const PATHS: Record<VisitState, string> = {
  recorded: "M-6 0 l4 4 8 -9",
  missed: "M-5 -5 l10 10 M-5 5 l10 -10",
  "not-due": "M-5 -5 h10 l-10 10 h10 Z",
  unknown: "M-5 -3 q5 -7 10 0 q0 4 -5 5 M0 5 v2",
};
/** The widest line that still leaves each shape open. */
const MOST_STROKE = 2.5;

/** One shape for each outcome, the same in a cell and in the key. */
export function VisitMark({
  state,
  x,
  y,
  color,
  halo = 0,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(scales.stroke(stroke.default), MOST_STROKE);
  return (
    <g transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{ kind: "path", d: PATHS[state] }}
        profile={sketch.shape}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth + 2 * halo}
        strokeLinecap={halo > 0 ? "round" : undefined}
      />
    </g>
  );
}
