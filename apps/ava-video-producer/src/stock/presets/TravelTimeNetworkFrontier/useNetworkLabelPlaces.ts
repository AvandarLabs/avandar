import { useMemo } from "react";
import {
  getNetworkLabelPlaces,
  type NetworkLabelPlaces,
} from "./getNetworkLabelPlaces";
import type { Input } from "./TravelTimeNetworkFrontier.schema";

/** The places of all labels on the network, worked out once for all frames. */
export function useNetworkLabelPlaces(input: Input): NetworkLabelPlaces {
  const content = JSON.stringify(input);
  return useMemo(() => {
    return getNetworkLabelPlaces(JSON.parse(content));
  }, [content]);
}
