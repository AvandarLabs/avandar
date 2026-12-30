import { GlobeProjection } from "../../geography/GlobeProjection/GlobeProjection";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

const GLOBE = { x: 115, y: 175, radius: 65 };

/** A globe for context; it does not locate the detached tile. */
export function GlobeContext(): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-globe-context="true">
      <SteadyShape
        shape={{ kind: "circle", cx: GLOBE.x, cy: GLOBE.y, r: GLOBE.radius }}
        profile={tokens.sketch.shape}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
      />
      <path
        transform={`translate(${GLOBE.x} ${GLOBE.y})`}
        d={GlobeProjection.getLandPathFromView({
          centerLongitude: 0,
          centerLatitude: 15,
          radius: GLOBE.radius,
        })}
        fill={tokens.color.inactive}
        fillOpacity={atomic.opacity["70"]}
      />
    </g>
  );
}
