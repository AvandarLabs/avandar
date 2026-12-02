import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { getEventBusOrdinalSlot } from "../../presets/EventBus/getEventBusEndpointLayout";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENDPOINT_NUMBER_SIZE } from "./EventBus.constants";
import type { SubscriberOrdinalData } from "./EventBus.types";
import type { ReactNode } from "react";

type Props = SubscriberOrdinalData;

/** Renders the subscriber ordinal layer for EventBus. */
export function SubscriberOrdinal(options: Readonly<Props>): ReactNode {
  const slot = getEventBusOrdinalSlot({
    index: options.i,
    kind: "subscribers",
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
        descriptor: LEGACY_DISPLAY_COPY["event-bus"].subscriberNumber,
        values: { number: `0${options.i + 1}` },
      })}
    </Text>
  );
}
