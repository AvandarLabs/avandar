import { getPacketStreamFooterSlots } from "./getPacketStreamFooterSlots";
import { getPacketStreamHeaderLayout } from "./getPacketStreamHeaderLayout";
import { getPacketStreamLaneLayout } from "./getPacketStreamLaneLayout";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { PacketStreamInput } from "./PacketStream.schema";

/** Complete stationary text inventory. Receipts and packets paint no copy. */
export function getPacketStreamTextSlots({
  input,
  theme,
}: GetPacketStreamTextSlotsOptions): readonly SingleLineTextSlot[] {
  const header = getPacketStreamHeaderLayout({ heading: input.heading, theme });
  return [
    header.eyebrow,
    header.heading,
    ...input.lanes.map((lane, index) => {
      return getPacketStreamLaneLayout({ label: lane.label, index, theme })
        .label;
    }),
    ...getPacketStreamFooterSlots(theme),
  ];
}

type GetPacketStreamTextSlotsOptions = StockTextSlotContext<PacketStreamInput>;
