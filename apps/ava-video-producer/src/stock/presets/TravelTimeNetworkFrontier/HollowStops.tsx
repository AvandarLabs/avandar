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
