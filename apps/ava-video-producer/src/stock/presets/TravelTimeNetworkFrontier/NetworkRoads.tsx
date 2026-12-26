import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTickFromTip } from "./getTickFromTip";
import type { NetworkRoad } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = { roads: readonly NetworkRoad[]; accent: string };

function _getShapeFromEnds([from, to]: ReadonlyArray<
  Readonly<{ x: number; y: number }>
>) {
  return {
    kind: "line",
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
  } as const;
}

/** All roads as they are before anyone travels on them. */
export function PlainRoads({ roads, accent }: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("default");
  const quiet = useQuietLineColor({ accent, on: "ground" });
  return roads.map(({ id, from, to }) => {
    return (
      <SteadyShape
        key={id}
        shape={_getShapeFromEnds([from, to])}
        profile={profile}
        stroke={quiet}
        strokeWidth={strokeWidth}
      />
    );
  });
}

/** The stretches the clock has come along, up to exactly where it is. */
export function TraveledRoads({ roads, accent }: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("emphasis");
  return roads.flatMap(({ id, from, to, stretches }) => {
    return stretches.map((stretch) => {
      const ends = stretch.map((share) => {
        return {
          x: from.x + share * (to.x - from.x),
          y: from.y + share * (to.y - from.y),
        };
      });
      return (
        <g key={`${id}:${stretch[0] > 0}`} data-frontier-road={id}>
          <SteadyShape
            shape={_getShapeFromEnds(ends)}
            profile={profile}
            stroke={accent}
            strokeWidth={strokeWidth}
          />
        </g>
      );
    });
  });
}

/** A line across every place where the budget ends on a road. */
export function EndTicks({ roads, accent }: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("default");
  return roads.flatMap((road) => {
    return road.tips.map((tip, index) => {
      return (
        <SteadyShape
          key={`${road.id}:${index}`}
          data-end-tick={road.id}
          shape={_getShapeFromEnds(getTickFromTip({ road, tip }))}
          profile={profile}
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      );
    });
  });
}
