import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STOP } from "./networkPlaces.constants";
import { StopSign } from "./StopSign";
import type { NetworkStop } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = { stops: readonly NetworkStop[]; accent: string };

/**
 * The ground under every stop, out to its widest ring, so that no road shows
 * inside a sign.
 */
export function StopGrounds({
  stops,
}: Readonly<Pick<Props, "stops">>): ReactNode {
  const { ground } = GraphicThemeHooks.useGraphicTokens().color;
  return stops.map(({ id, point, radius, isStart }) => {
    return (
      <circle
        key={id}
        cx={point.x}
        cy={point.y}
        r={isStart ? radius + STOP.ringStep : radius}
        fill={ground}
      />
    );
  });
}

/** All stops as they are before the clock gets there. */
export function HollowStops({ stops, accent }: Readonly<Props>): ReactNode {
  return stops.map(({ id, point, radius, isStart }) => {
    return (
      <g key={id} data-stop-hollow={id}>
        <StopSign
          {...{ ...point, radius, isStart, accent }}
          isReached={false}
        />
      </g>
    );
  });
}

/** The full signs of the stops that the clock has reached. */
export function ReachedStops({ stops, accent }: Readonly<Props>): ReactNode {
  return stops.map((stop) => {
    const { id, point, radius, isStart, isReached } = stop;
    return (
      <g
        key={id}
        data-shortest-cost={stop.cost}
        data-predecessor={stop.predecessor ?? ""}
        data-stop-reached={isReached}
        data-reachable={isReached}
      >
        {isReached ? (
          <StopSign {...{ ...point, radius, isStart, isReached, accent }} />
        ) : undefined}
      </g>
    );
  });
}
