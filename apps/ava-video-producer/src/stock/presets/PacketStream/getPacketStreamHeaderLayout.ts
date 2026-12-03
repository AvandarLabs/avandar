import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import { HEADING_SIZE } from "../../graphics-data/PacketStream/PacketStream.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Packet stream headings at their authored baselines and named scale step. */
export function getPacketStreamHeaderLayout({
  heading,
  theme,
}: GetPacketStreamHeaderLayoutOptions): Readonly<{
  eyebrow: SingleLineTextSlot;
  heading: SingleLineTextSlot;
}> {
  return {
    eyebrow: getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["packet-stream"].packetStream,
      }),
      identity: {
        item: "packet-stream",
        slotId: "header.packetStream",
        fieldPath: ["displayCopy", "packetStream"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    heading: {
      item: "packet-stream",
      slotId: "heading",
      fieldPath: ["heading"],
      tokenPath: "text.graphic.title",
      text: heading,
      ...getEffectiveStockTextStyle({
        role: theme.semantic.text.graphic.title,
        codeRole: theme.semantic.text.graphic.code,
        fontSizes: theme.mantine.fontSizes,
        size: HEADING_SIZE,
      }),
      policy: "single-line",
      x: 64,
      y: 112,
      width: 832,
      availableBounds: { x: 64, y: 0, width: 832, height: 155 },
      classicReference: { fontId: "arial", fontSize: 29 },
    },
  };
}

type GetPacketStreamHeaderLayoutOptions = Readonly<{
  heading: string;
  theme: ResolvedVideoTheme;
}>;
