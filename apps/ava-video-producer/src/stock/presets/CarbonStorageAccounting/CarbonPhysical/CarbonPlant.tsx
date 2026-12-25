import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import { CarbonTower } from "./CarbonTower";
import type { ReactNode } from "react";

const { air, boundary, inlet, valve } = CARBON_PLACES;

/** The air, the plant's boundary, and the batch that waits at the valve. */
export function CarbonPlant({
  accent,
}: Readonly<{ accent: string }>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const { left, top, right, bottom } = boundary;
  return (
    <>
      <rect data-air {...air} fill={color.surface} />
      <SteadyShape
        profile={sketch.shape}
        strokeWidth={strokeWidth}
        shape={{
          kind: "path",
          d: `M${left} ${top} H${right} V${bottom} H${left} Z`,
        }}
        stroke={color.line}
        strokeDasharray={atomic.dash.boundary.join(" ")}
      />
      <g data-inlet>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${inlet.x} ${air.y + air.height} V${valve.y}`,
          }}
          profile={sketch.shape}
          stroke={accent}
          strokeWidth={inlet.width}
        />
      </g>
      <CarbonTower />
    </>
  );
}
