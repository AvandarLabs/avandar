import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useMapInk } from "./useMapInk";
import type { ReactNode } from "react";

type Props = {
  /** Where the point is that it starts from. */
  x: number;
  y: number;
  /** How far it goes, to the left if it is negative. */
  length: number;
  /** Its color, or none for the one that stands out from the map. */
  color?: string;
};

/** A line from a point to the edge of its circle. */
export function RadiusLine({
  x,
  y,
  length,
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const ink = useMapInk();
  return (
    <SteadyShape
      shape={{ kind: "line", x1: x, y1: y, x2: x + length, y2: y }}
      profile={sketch.shape}
      stroke={color ?? ink}
      strokeWidth={strokeWidth}
    />
  );
}
