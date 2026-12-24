import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useConvoyStrokes } from "../useConvoyStrokes";
import type { ConvoyPoint } from "../getConvoyPath";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  /** From 0 for closed to 1 for open. */
  opening: number;
  accent: string;
  /** The center of its keeper on the stage. */
  keeper: ConvoyPoint;
};

/** The gate over the parking place, with its keeper out of the way. */
export function ArrivalGate({
  x,
  y,
  opening,
  accent,
  keeper,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useConvoyStrokes();
  return (
    <g data-gate="arrival" transform={`translate(${x} ${y})`}>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M-25 -28 V-52 M25 -28 V-52 M-25 -40 L${25 - 42 * opening} ${-40 - 28 * opening}`,
        }}
        profile={tokens.sketch.shape}
        stroke={accent}
        strokeWidth={strokes.gate}
      />
      <g data-keeper="arrival">
        <PersonGlyph
          x={keeper.x - x}
          y={keeper.y - y}
          size={30}
          color={tokens.color.accentAlt}
        />
      </g>
    </g>
  );
}
