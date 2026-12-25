import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AQUIFER_PLACES } from "../aquiferPlaces.constants";
import type { ReactNode } from "react";

type Props = { accent: string; height: number };

const { left, right, bottom, height: fullHeight } = AQUIFER_PLACES.tank;
const EARTH = "M 280 222 Q 380 202 480 222 Q 580 242 720 222 V 397 H 280 Z";
const WALLS = `M ${left} ${bottom - fullHeight} V ${bottom} H ${right} V ${
  bottom - fullHeight
}`;

/** The aquifer in the ground, filled to the storage of the frame. */
export function AquiferTank({ accent, height }: Readonly<Props>): ReactNode {
  const { alpha, color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const outline = { profile: sketch.shape, strokeWidth };
  const waterTop = bottom - height;
  return (
    <>
      <SteadyShape
        {...outline}
        shape={{ kind: "path", d: EARTH }}
        fill={color.surface}
        stroke={color.line}
      />
      <rect
        data-aquifer-fill="true"
        x={left}
        y={waterTop}
        width={right - left}
        height={height}
        fill={accent}
        fillOpacity={alpha.guide}
      />
      {height > 0 ? (
        <SteadyShape
          {...outline}
          data-water-line
          shape={{ kind: "path", d: `M${left} ${waterTop} H${right}` }}
          stroke={accent}
        />
      ) : undefined}
      <SteadyShape
        {...outline}
        shape={{ kind: "path", d: WALLS }}
        stroke={color.inactive}
        fill="none"
      />
    </>
  );
}
