import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Arrival } from "../../graphics-common/Arrive/Arrival";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EndpointPanel } from "./EndpointPanel";
import {
  CARD,
  ENDPOINT_NUMBER_SIZE,
  PRODUCER_ROW,
  SUBSCRIBER_ROW,
} from "./EventBus.constants";
import { useBusEntrance } from "./useBusEntrance";
import { useEndpointCardFit } from "./useEndpointCardFit";
import type { BusEndpointPlace } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  place: BusEndpointPlace;
  name: string;
};

const ROWS = { producers: PRODUCER_ROW, subscribers: SUBSCRIBER_ROW };
const { producerNumber, subscriberNumber } = LEGACY_DISPLAY_COPY["event-bus"];
const NUMBERS = { producers: producerNumber, subscribers: subscriberNumber };

/** The number under a card, counted from one on its own side. */
function _getNumberText({
  side,
  index,
}: Readonly<Pick<BusEndpointPlace, "side" | "index">>): string {
  return getStockDisplayCopyFromDescriptor({
    descriptor: NUMBERS[side],
    values: { number: `0${index + 1}` },
  });
}

/** The card of one producer or subscriber with its name and its number. */
export function EndpointCard({
  frame,
  place,
  name,
}: Readonly<Props>): ReactNode {
  const { side, index, centerX } = place;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { opacity, ...arrival } = useBusEntrance({
    frame,
    endpoint: { ...place, part: "card" },
  });
  const row = ROWS[side];
  const panel = { x: centerX - CARD.width / 2, y: row.cardTop, ...CARD };
  const fit = useEndpointCardFit({ panel, side, index });
  return (
    <g data-bus-endpoint={`${side}.${index}`}>
      <Arrival motion={motion} frame={frame} {...arrival}>
        <EndpointPanel box={panel}>
          <Text
            role="itemLabel"
            x={centerX}
            y={row.labelY}
            anchor="middle"
            fit={fit}
          >
            {name}
          </Text>
        </EndpointPanel>
      </Arrival>
      <g opacity={opacity}>
        <Text
          role="detail"
          x={centerX}
          y={row.numberY}
          size={ENDPOINT_NUMBER_SIZE}
          anchor="middle"
        >
          {_getNumberText(place)}
        </Text>
      </g>
    </g>
  );
}
