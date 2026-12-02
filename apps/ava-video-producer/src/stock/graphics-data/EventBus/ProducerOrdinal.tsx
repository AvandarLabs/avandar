import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { getEventBusOrdinalSlot } from "../../presets/EventBus/getEventBusEndpointLayout";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENDPOINT_NUMBER_SIZE } from "./EventBus.constants";
import type { ProducerOrdinalData } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = ProducerOrdinalData;

/** Renders the producer ordinal layer for EventBus. */
export function ProducerOrdinal(options: Readonly<Props>): ReactNode {
  const slot = getEventBusOrdinalSlot({
    index: options.i,
    kind: "producers",
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <Text
      role="detail"
      x={slot.x}
      y={slot.y}
      fit={getFitFromSlot(slot)}
      size={ENDPOINT_NUMBER_SIZE}
      anchor="middle"
    >
      {getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["event-bus"].producerNumber,
        values: { number: `0${options.i + 1}` },
      })}
    </Text>
  );
}
