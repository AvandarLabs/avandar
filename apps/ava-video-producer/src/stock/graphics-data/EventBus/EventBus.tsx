import { BusStem } from "./BusStem";
import { BusTrack } from "./BusTrack";
import { EndpointCard } from "./EndpointCard";
import { getEndpointPlaces } from "./getEndpointPlaces";
import { getIngressFromFrame } from "./getIngressFromFrame";
import { IngressMark } from "./IngressMark";
import { useTapEmphasis } from "./useTapEmphasis";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { EventBusInput } from "../../presets/EventBus/EventBus.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: EventBusInput };

/** Both rows, producers first, so a producer's index finds its place. */
const SIDES = ["producers", "subscribers"] as const;

/**
 * Producers and subscribers around one shared bus. Events only ever travel from
 * a producer to the bus, and the subscribers' marks answer at another time, so
 * the picture never suggests who receives what. The input's `showPackets` turns
 * both off and leaves the rest as it is.
 */
export function EventBus({ input, frame, accent }: Readonly<Props>): ReactNode {
  const places = SIDES.flatMap((side) => {
    return getEndpointPlaces({ side, count: input[side].length });
  });
  const tapEmphasis = useTapEmphasis(frame);
  const ingress = input.showPackets
    ? getIngressFromFrame({ frame, numProducers: input.producers.length })
    : undefined;
  return (
    <g>
      <BusTrack frame={frame} heading={input.heading} accent={accent} />
      {places.map((place) => {
        const isTap = place.side === "subscribers";
        return (
          <BusStem
            key={`${place.side}-${place.centerX}`}
            frame={frame}
            place={place}
            emphasis={isTap && input.showPackets ? tapEmphasis : 0}
          />
        );
      })}
      {ingress ? (
        <IngressMark
          frame={frame}
          ingress={ingress}
          centerX={places[ingress.producerIndex].centerX}
        />
      ) : null}
      {places.map((place) => {
        return (
          <EndpointCard
            key={`${place.side}-${place.centerX}`}
            frame={frame}
            place={place}
            name={input[place.side][place.index]}
          />
        );
      })}
    </g>
  );
}
