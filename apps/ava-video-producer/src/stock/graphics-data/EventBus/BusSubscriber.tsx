import { getEventBusEndpointPosition } from "../../presets/EventBus/getEventBusEndpointLayout";
import { SubscriberConnection } from "./SubscriberConnection";
import { SubscriberOrdinal } from "./SubscriberOrdinal";
import type { BusSubscriberData } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = BusSubscriberData;

/** Renders the bus subscriber layer for EventBus. */
export function BusSubscriber({
  input,
  frame,
  atomic,
  color,
  name,
  i,
}: Readonly<Props>): ReactNode {
  const { x, center } = getEventBusEndpointPosition(i);
  const from = { x: center, y: 335 };
  const to = { x: center, y: 418 };
  return (
    <g key={name}>
      <SubscriberConnection
        {...{
          input,
          frame,
          atomic,
          color,
          name,
          i,
          x,
          center,
          from,
          to,
        }}
      />
      <SubscriberOrdinal {...{ i, center }} />
    </g>
  );
}
