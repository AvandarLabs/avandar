import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getStopRowRooms } from "./getStopRowRooms";
import { StopRow } from "./StopRow";
import type { NetworkState } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = {
  state: NetworkState;
  budget: number;
  showCosts: boolean;
  frame: number;
  accent: string;
};

/**
 * All stops with their numbers. Their names stand from the start, and their
 * signs come with the network. The time to a stop appears when it is reached.
 * For the others, the end of the clock compares it with the budget.
 */
export function StopList({
  state: { stops, isResult },
  budget,
  showCosts,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const rows = stops.map((stop, index) => {
    return getStopRowRooms({ stop, index, budget });
  });
  const type = useRoomyType({
    step: "xs",
    rooms: rows.flatMap((row) => {
      return Object.values(row);
    }),
  });
  return stops.map((stop, index) => {
    return (
      <StopRow
        key={stop.id}
        {...{ stop, index, type, frame, accent }}
        rooms={rows[index]}
        hasTime={showCosts && (stop.isReached || isResult)}
      />
    );
  });
}
