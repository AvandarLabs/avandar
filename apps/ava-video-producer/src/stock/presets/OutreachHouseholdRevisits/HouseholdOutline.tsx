import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  x: number;
  y: number;
  color: string;
  strokeWidth: number;
};

/** Paints the home and its connector to the stationary list row. */
export function HouseholdOutline({
  id,
  index,
  x,
  y,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${x + 19} ${y} L600 ${112 + index * 38} H620`,
        }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        fill="none"
      />
      <g data-home-outline={id}>
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${x - 18} ${y - 3} L${x} ${y - 20} L${x + 18} ${y - 3} V${y + 20} H${x - 18} Z`,
          }}
          profile={tokens.sketch.shape}
          fill={tokens.color.surface}
          stroke={color}
          strokeWidth={strokeWidth}
        />
      </g>
    </>
  );
}
