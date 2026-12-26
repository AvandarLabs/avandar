import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { NETWORK_CUES } from "./networkCues.constants";
import { NetworkLabels } from "./NetworkLabels";
import { EndTicks, PlainRoads, TraveledRoads } from "./NetworkRoads";
import { HollowStops, ReachedStops } from "./NetworkStops";
import type { NetworkLabelPlaces } from "./getNetworkLabelPlaces";
import type { NetworkState } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = {
  state: NetworkState;
  places: NetworkLabelPlaces;
  frame: number;
  accent: string;
};

/**
 * The roads and the stops. The color of travel runs over a hollow stop up to
 * its middle, and the stop fills on the frame it arrives there.
 */
export function NetworkMap({
  state,
  places,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { stops, roads, isResult } = state;
  return (
    <CueFadeIn
      data-network-plot="network"
      frame={frame}
      cue={NETWORK_CUES.network}
      last={NETWORK_CUES.networkWhole}
      step="reveal"
    >
      <PlainRoads roads={roads} accent={accent} />
      <HollowStops stops={stops} accent={accent} />
      <TraveledRoads roads={roads} accent={accent} />
      <ReachedStops stops={stops} accent={accent} />
      {isResult ? <EndTicks roads={roads} accent={accent} /> : undefined}
      <NetworkLabels state={state} places={places} accent={accent} />
    </CueFadeIn>
  );
}
