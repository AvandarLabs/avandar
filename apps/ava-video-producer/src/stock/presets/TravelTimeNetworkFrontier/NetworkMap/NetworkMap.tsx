import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { EndTicks } from "../EndTicks";
import { HollowStops } from "../HollowStops";
import { NETWORK_CUES } from "../networkCues.constants";
import { NetworkLabels } from "../NetworkLabels";
import { PlainRoads } from "../PlainRoads";
import { ReachedStops } from "../ReachedStops";
import { StopGrounds } from "../StopGrounds";
import { TraveledRoads } from "../TraveledRoads";
import type { NetworkLabelPlaces } from "../getNetworkLabelPlaces";
import type { NetworkState } from "../getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = {
  state: NetworkState;
  places: NetworkLabelPlaces;
  frame: number;
  accent: string;
};

/**
 * The roads, and over them the stops. A road that only passes a stop goes on
 * beneath it, and a stop fills on the frame the clock reaches it.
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
      <TraveledRoads roads={roads} accent={accent} />
      <StopGrounds stops={stops} />
      <HollowStops stops={stops} accent={accent} />
      <ReachedStops stops={stops} accent={accent} />
      {isResult ? <EndTicks roads={roads} accent={accent} /> : undefined}
      <NetworkLabels state={state} places={places} accent={accent} />
    </CueFadeIn>
  );
}
