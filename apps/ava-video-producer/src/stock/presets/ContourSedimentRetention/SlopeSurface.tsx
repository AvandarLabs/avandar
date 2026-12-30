import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HILL } from "./sedimentScene/sedimentScene.constants";
import { useSedimentStrokes } from "./useSedimentStrokes";
import type { ReactNode } from "react";

const { crest, toe, right, depth } = HILL;

/** The far edge of the surface, straight behind the hill's cut edge. */
const FAR_EDGE = `L${crest.x} ${crest.y - depth}L${toe.x} ${toe.y - depth}H${right}`;

/**
 * The top of the hill as it reaches back behind its cut edge. It gives the
 * steward ground to stand on while the sediment runs along the edge in front
 * of them.
 */
export function SlopeSurface(): ReactNode {
  const { sketch, color } = GraphicThemeHooks.useGraphicTokens();
  const strokes = useSedimentStrokes();
  const start = `M${crest.x} ${crest.y}`;
  return (
    <g data-slope-surface="behind">
      <path
        d={`${start}${FAR_EDGE}V${toe.y}H${toe.x}Z`}
        fill={color.elevated}
      />
      <SteadyShape
        shape={{ kind: "path", d: `${start}${FAR_EDGE}V${toe.y}` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={strokes.surface}
        strokeLinejoin="round"
      />
    </g>
  );
}
