import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { ReactNode } from "react";

const { tower } = CARBON_PLACES;
/** The heights of the slats on the tower. */
const SLATS = [214, 224, 234];

/** The capture unit around the inlet. */
export function CarbonTower(): ReactNode {
  const { color, corner, sketch } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  return (
    <>
      <SteadyRect
        data-tower
        {...tower}
        rx={scales.corner(corner.cell)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: SLATS.map((y) => {
            return `M${tower.x + 8} ${y} H${tower.x + tower.width - 8}`;
          }).join(" "),
        }}
        profile={sketch.shape}
        stroke={color.inactive}
        strokeWidth={strokeWidth}
      />
    </>
  );
}
