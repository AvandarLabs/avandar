import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VERTEX } from "./detailPlaces.constants";
import type { VertexState } from "./getDetailStateFromInput";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  state: VertexState;
  accent: string;
  /** Names the point of the line, when it stands on the plot. */
  index?: number;
  /** Whether it goes around the mark of a point on the same place. */
  isAround?: boolean;
};

/** How far the cross of a removed point reaches from its middle. */
const CROSS = VERTEX.radius * Math.SQRT1_2;

/**
 * The sign of a point: full once it stays, open while nothing is known, and
 * crossed once it goes. It is the same on the plot, in the list and beside
 * the counts.
 */
export function VertexMark({
  x,
  y,
  state,
  accent,
  index,
  isAround = false,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = Math.min(useCappedStroke("default"), VERTEX.line);
  const isKept = state === "kept";
  const line = {
    profile: sketch.shape,
    stroke: isKept ? accent : quiet,
    strokeWidth,
  };
  const fill = isKept ? accent : color.ground;
  return (
    <g data-vertex-state={state}>
      <SteadyShape
        {...line}
        data-source-vertex={index}
        data-vertex-state={state}
        data-kept-index={isKept ? index : undefined}
        shape={{
          kind: "circle",
          cx: x,
          cy: y,
          r: isAround ? VERTEX.ring : VERTEX.radius,
        }}
        fill={isAround ? "none" : fill}
      />
      {state === "removed" && !isAround ? (
        <SteadyShape
          {...line}
          shape={{
            kind: "path",
            d: `M${x - CROSS} ${y - CROSS} L${x + CROSS} ${y + CROSS} M${x - CROSS} ${y + CROSS} L${x + CROSS} ${y - CROSS}`,
          }}
        />
      ) : undefined}
    </g>
  );
}
