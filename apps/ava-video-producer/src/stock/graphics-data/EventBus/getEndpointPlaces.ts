import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import { CARD_SPACING } from "./EventBus.constants";
import type { BusEndpointPlace, BusSide } from "./EventBus.types";

/** Places one row of `EventBus`, centered over the bus by its own count. */
export function getEndpointPlaces({
  side,
  count,
}: Readonly<{ side: BusSide; count: number }>): readonly BusEndpointPlace[] {
  return Array.from({ length: count }, (_, index) => {
    return {
      side,
      index,
      centerX: GRAPHIC_WIDTH / 2 + (index - (count - 1) / 2) * CARD_SPACING,
    };
  });
}
