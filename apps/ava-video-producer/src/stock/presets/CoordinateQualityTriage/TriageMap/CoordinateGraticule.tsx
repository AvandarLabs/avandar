import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MAP } from "../triagePlaces.constants";
import { CoordinateGraticuleRulers } from "./CoordinateGraticuleRulers";
import type { ReactNode } from "react";

/** The heaviest line that keeps the grid behind the points. */
const HEAVIEST = 2;
/** The lines between the edges, as shares of the way across. */
const SHARES = [0.25, 0.5, 0.75];

/** A plain grid from limit to limit. It is no map of real places. */
export function CoordinateGraticule(): ReactNode {
  const { color, alpha, sketch } = GraphicThemeHooks.useGraphicTokens();
  const hairline = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const { x, y, width, height } = MAP;
  return (
    <g data-map-grid="">
      <SteadyRect
        {...{ x, y, width, height }}
        fill="none"
        stroke={color.line}
        strokeWidth={hairline}
      />
      {SHARES.map((share) => {
        const [across, down] = [x + share * width, y + share * height];
        return (
          <SteadyShape
            key={share}
            shape={{
              kind: "path",
              d: `M${across} ${y} V${y + height} M${x} ${down} H${x + width}`,
            }}
            profile={sketch.shape}
            stroke={color.line}
            strokeOpacity={alpha.guide}
            strokeWidth={hairline}
          />
        );
      })}
      <CoordinateGraticuleRulers />
    </g>
  );
}
