import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VERTEX } from "./detailPlaces.constants";
import type { ReactNode } from "react";

/** The ring around the point that is measured, on the plot and in the list. */
export function VertexRing({
  x,
  y,
}: Readonly<{ x: number; y: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const width = Math.min(useCappedStroke("default"), VERTEX.line);
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: VERTEX.ring }}
      profile={sketch.shape}
      stroke={color.highlight}
      strokeWidth={width}
    />
  );
}
