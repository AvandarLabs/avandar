import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { ReactNode } from "react";

type Props = { surfaceY: number; color: string };

const { left, right, floor } = STORMWATER_PLACES.basin;

/** The water in the basin. Its surface shows however little there is. */
export function HeldWater({ surfaceY, color }: Readonly<Props>): ReactNode {
  const { alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <>
      <rect
        data-water="detention"
        x={left}
        y={surfaceY}
        width={right - left}
        height={floor - surfaceY}
        fill={color}
        fillOpacity={alpha.dimmed}
      />
      {surfaceY < floor ? (
        <g data-surface>
          <SteadyShape
            shape={{ kind: "path", d: `M${left} ${surfaceY} H${right}` }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={strokeWidth}
          />
        </g>
      ) : undefined}
    </>
  );
}
