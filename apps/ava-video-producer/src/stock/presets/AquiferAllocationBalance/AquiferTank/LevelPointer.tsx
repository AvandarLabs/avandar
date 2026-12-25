import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  x: number;
  /** The level it points at. */
  y: number;
};

const DOT_RADIUS = 2.5;

/** A thin line from a storage amount down to its level in the tank. */
export function LevelPointer({ x, y }: Readonly<Props>): ReactNode {
  const { alpha, sketch, text } = GraphicThemeHooks.useGraphicTokens();
  const ink = text.graphic.data.color;
  const { pointerY } = AQUIFER_PLACES.readouts;
  return (
    <g data-level-pointer opacity={alpha.guide}>
      <SteadyShape
        shape={{ kind: "path", d: `M${x} ${pointerY} V${y}` }}
        profile={sketch.shape}
        stroke={ink}
        strokeWidth={useCappedStroke("hairline")}
      />
      <circle cx={x} cy={y} r={DOT_RADIUS} fill={ink} />
    </g>
  );
}
