import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { LANE_LABEL_SIZE } from "../../graphics-data/PacketStream/PacketStream.constants";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stationary lane and its label. Moving packets contain paths only. */
export function getPacketStreamLaneLayout({
  label,
  index,
  theme,
}: GetPacketStreamLaneLayoutOptions): Readonly<{
  y: number;
  label: SingleLineTextSlot;
}> {
  const y = 208 + index * 102;
  return {
    y,
    label: {
      item: "packet-stream",
      slotId: `lanes.${index}.label`,
      fieldPath: ["lanes", index, "label"],
      tokenPath: "text.graphic.field",
      text: label,
      ...getEffectiveStockTextStyle({
        role: theme.semantic.text.graphic.field,
        codeRole: theme.semantic.text.graphic.code,
        fontSizes: theme.mantine.fontSizes,
        size: LANE_LABEL_SIZE,
      }),
      policy: "single-line",
      x: 64,
      y: y + 5,
      width: 150,
      availableBounds: { x: 64, y: y - 51, width: 150, height: 102 },
      classicReference: { fontId: "courier", fontSize: 16 },
    },
  };
}

type GetPacketStreamLaneLayoutOptions = Readonly<{
  label: string;
  index: number;
  theme: ResolvedVideoTheme;
}>;
