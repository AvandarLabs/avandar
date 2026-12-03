import { getEventBusEndpointLayout } from "./getEventBusEndpointLayout";
import { getEventBusHeadingSlot } from "./getEventBusHeadingSlot";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { EventBusInput } from "./EventBus.schema";

/** Every painted bus string. Packet toggles change paths rather than copy. */
export function getEventBusTextSlots({
  input,
  theme,
}: GetEventBusTextSlotsOptions): readonly SingleLineTextSlot[] {
  return [
    getEventBusHeadingSlot({ heading: input.heading, theme }),
    ...(["producers", "subscribers"] as const).flatMap((kind) => {
      return input[kind].flatMap((name, index) => {
        const layout = getEventBusEndpointLayout({ name, index, kind, theme });
        return [layout.slot, layout.ordinal];
      });
    }),
  ];
}

type GetEventBusTextSlotsOptions = StockTextSlotContext<EventBusInput>;
