import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RING_RADIUS } from "../clusterPlaces.constants";
import type { ReactNode } from "react";

/** The ring that marks the chosen day: around a pin, or beside its name. */
export function DayRing({
  x,
  y,
}: Readonly<{ x: number; y: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const width = useCappedStroke("default");
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: x, cy: y, r: RING_RADIUS }}
      profile={sketch.shape}
      stroke={color.highlight}
      strokeWidth={width}
    />
  );
}
