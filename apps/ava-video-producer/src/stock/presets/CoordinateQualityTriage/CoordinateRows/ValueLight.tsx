import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TriagedRow } from "../makeCoordinateTriageFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  row: TriagedRow;
  field: "latitude" | "longitude";
  frame: number;
  color: string;
  box: { x: number; y: number; width: number; height: number; rx: number };
};

/** The heaviest edge that touches neither the value nor the row's name. */
const HEAVIEST = 1.5;

/** The light behind a value. It is on in full before the row's key leaves. */
export function ValueLight({
  row,
  field,
  frame,
  color,
  box,
}: Readonly<Props>): ReactNode {
  const { alpha, stroke } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      data-lit-value={`${row.id}-${field}`}
      data-lit-row={row.id}
      opacity={getCueProgress({
        frame,
        cue: row.lightsAt,
        frames: motion.chip,
        last: row.leavesAt - 1,
        easing: motion.reveal.easing,
      })}
    >
      <rect {...box} fill={color} fillOpacity={shapes.wash(alpha.tint)} />
      <g data-lit-part="outline">
        <SteadyRect
          {...box}
          fill="none"
          stroke={color}
          strokeWidth={Math.min(shapes.stroke(stroke.hairline), HEAVIEST)}
        />
      </g>
    </g>
  );
}
