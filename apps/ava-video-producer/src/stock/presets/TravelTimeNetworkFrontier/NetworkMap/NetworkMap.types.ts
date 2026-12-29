import type { NetworkRoad } from "../getNetworkStateFromInput";

/** The roads of the map, in the accent of the film. */
export type NetworkRoadsProps = {
  roads: readonly NetworkRoad[];
  accent: string;
};
