import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./samplePlaces.constants";
import type { MapBadgeLeader } from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import type { ReactNode } from "react";

type Props = Pick<MapBadgeLeader, "from" | "to"> & { color: string };

/** The short line from a site to its number. It ends at the number's edge. */
export function SiteLine({ from, to, color }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const share = 1 - BADGE.radius / Math.hypot(to.x - from.x, to.y - from.y);
  return (
    <g data-site-line="">
      <SteadyShape
        shape={{
          kind: "line",
          x1: from.x,
          y1: from.y,
          x2: from.x + share * (to.x - from.x),
          y2: from.y + share * (to.y - from.y),
        }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
