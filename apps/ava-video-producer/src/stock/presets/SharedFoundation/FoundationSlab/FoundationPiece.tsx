import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { SLAB } from "../foundationGeometry";
import type {
  FoundationOutline,
  FoundationPieceShape,
} from "./foundationSlab.types";
import type { ReactNode } from "react";

/** One blank piece, with a border of its own as long as it stands alone. */
export function FoundationPiece({
  piece: { side, x, width, offset },
  outline,
  isWhole,
  fill,
}: Readonly<{
  piece: FoundationPieceShape;
  outline: FoundationOutline;
  isWhole: boolean;
  fill: string;
}>): ReactNode {
  const box = { x, y: SLAB.y, width, height: SLAB.height };
  return (
    <g transform={`translate(${offset.x} ${offset.y})`}>
      <rect
        data-foundation-left={side === "left" ? true : undefined}
        data-foundation-right={side === "right" ? true : undefined}
        data-continuous-foundation={side === "continuous" ? true : undefined}
        {...box}
        // Halves that touch share a pixel edge instead of a soft seam.
        shapeRendering={isWhole ? "crispEdges" : undefined}
        fill={fill}
      />
      {isWhole ? undefined : (
        <g data-foundation-border={side}>
          <SteadyShape shape={{ kind: "rect", ...box }} {...outline} />
        </g>
      )}
    </g>
  );
}
