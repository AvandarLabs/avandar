import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getPacketStreamHeaderLayout } from "../../presets/PacketStream/getPacketStreamHeaderLayout";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HEADING_SIZE } from "./PacketStream.constants";
import type { Drawing } from "./PacketStream.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the stream heading layer for PacketStream. */
export function StreamHeading({ input, id }: Readonly<Props>): ReactNode {
  const { eyebrow, heading } = getPacketStreamHeaderLayout({
    heading: input.heading,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <defs>
        <clipPath id={`${id}-stream`}>
          <StockRect x={230} y={155} width={554} height={305} />
        </clipPath>
      </defs>
      <Eyebrow fit={getFitFromSlot(eyebrow)}>
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["packet-stream"].packetStream,
        })}
      </Eyebrow>
      <Text
        role="title"
        x={heading.x}
        y={heading.y}
        size={HEADING_SIZE}
        fit={getFitFromSlot(heading)}
      >
        {input.heading}
      </Text>
    </>
  );
}
