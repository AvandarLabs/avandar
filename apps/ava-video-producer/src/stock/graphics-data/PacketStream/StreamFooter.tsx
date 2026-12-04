import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Text } from "../../graphics-common/Text";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { getPacketStreamFooterSlots } from "../../presets/PacketStream/getPacketStreamFooterSlots";
import { SketchedShape } from "../../primitives/SketchedShape";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Drawing } from "./PacketStream.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** The footer's stage label in the legacy display copy. */
function _getFooterCopy(stage: "produce" | "transport" | "receive"): string {
  return getStockDisplayCopyFromDescriptor({
    descriptor: LEGACY_DISPLAY_COPY["packet-stream"][stage],
  });
}

/** Renders the stream footer layer for PacketStream. */
export function StreamFooter(props: Readonly<Props>): ReactNode {
  const [produce, transport, receive] = getPacketStreamFooterSlots(
    GraphicThemeHooks.useGraphicTheme(),
  );
  return (
    <>
      <SketchedShape
        shape={{ kind: "line", x1: 64, y1: 495, x2: 896, y2: 495 }}
        profile={props.sketch.shape}
        stroke={props.color.line}
        strokeWidth={props.hairline}
      />
      <Text
        role="meta"
        x={produce.x}
        y={produce.y}
        fit={getFitFromSlot(produce)}
      >
        {_getFooterCopy("produce")}
      </Text>
      <Text
        role="meta"
        x={transport.x}
        y={transport.y}
        anchor="middle"
        fit={getFitFromSlot(transport)}
      >
        {_getFooterCopy("transport")}
      </Text>
      <Text
        role="meta"
        x={receive.x}
        y={receive.y}
        anchor="end"
        fit={getFitFromSlot(receive)}
      >
        {_getFooterCopy("receive")}
      </Text>
    </>
  );
}
