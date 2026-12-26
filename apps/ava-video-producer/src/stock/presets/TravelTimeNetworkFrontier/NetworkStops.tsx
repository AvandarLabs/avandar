import { StopSign } from "./StopSign";
import type { NetworkStop } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = { stops: readonly NetworkStop[]; accent: string };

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
