import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BADGE } from "./layerPlaces.constants";
import type { MapBadgeLeader } from "../../geography/getMapBadgePlaces/getMapBadgePlaces";
import type { ReactNode } from "react";

type Props = { leaders: readonly MapBadgeLeader[] };

/** How wide the hatch opens for the line to a number. */
const LINE_WIDTH = 7;

/**
 * Openings in the hatch around every home and along the line to its number,
 * so that both can be seen on it.
 */
export function HomeClearings({ leaders }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      {leaders.map(({ from, to }) => {
        return (
          <g key={`${from.x} ${from.y}`}>
            <circle
              cx={from.x}
              cy={from.y}
              r={BADGE.clearing}
              fill={color.ground}
            />
            <SteadyShape
              shape={{
                kind: "line",
                x1: from.x,
                y1: from.y,
                x2: to.x,
                y2: to.y,
              }}
              profile={sketch.shape}
              stroke={color.ground}
              strokeWidth={LINE_WIDTH}
            />
          </g>
        );
      })}
    </g>
  );
}
