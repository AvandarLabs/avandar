import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getNetworkLabelPlaces } from "./getNetworkLabelPlaces";
import { getNetworkStateFromInput } from "./getNetworkStateFromInput";
import { NETWORK_CUES } from "./networkCues.constants";
import { NetworkHeadings } from "./NetworkHeadings";
import { NetworkMap } from "./NetworkMap/NetworkMap";
import { RoadKeyList } from "./RoadKeyList";
import { StopList } from "./StopList";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * How far a time budget reaches on a network of roads. One clock runs to the
 * budget, colors the roads as far as it has come, and fills each stop when it
 * gets there, on the map and in the list. How far apart the stops are drawn
 * says nothing about the time between them.
 */
export function TravelTimeNetworkFrontier({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const state = getNetworkStateFromInput({ input, frame });
  const places = getNetworkLabelPlaces(input);
  const { modeLabel, budgetMinutes, showCosts } = input;
  return (
    <g>
      <NetworkHeadings {...{ modeLabel, budgetMinutes, frame }} />
      <NetworkMap {...{ state, places, frame, accent }} />
      <StopList
        {...{ state, showCosts, frame, accent }}
        budget={budgetMinutes}
      />
      <CueFadeIn
        frame={frame}
        cue={NETWORK_CUES.network}
        last={NETWORK_CUES.networkWhole}
        step="reveal"
      >
        <RoadKeyList
          roads={state.roads}
          places={places.roads}
          accent={accent}
        />
      </CueFadeIn>
    </g>
  );
}
