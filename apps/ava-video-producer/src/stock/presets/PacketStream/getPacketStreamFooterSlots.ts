import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Three equally separated footer labels below the stream divider. */
export function getPacketStreamFooterSlots(
  theme: ResolvedVideoTheme,
): readonly SingleLineTextSlot[] {
  return (["produce", "transport", "receive"] as const).map((field, index) => {
    const x = 64 + index * 416;
    return {
      item: "packet-stream",
      slotId: `footer.${field}`,
      fieldPath: ["displayCopy", field],
      tokenPath: "text.graphic.meta",
      text: getStockDisplayCopyFromDescriptor({
        descriptor: LEGACY_DISPLAY_COPY["packet-stream"][field],
      }),
      ...getEffectiveStockTextStyle({
        role: theme.semantic.text.graphic.meta,
        codeRole: theme.semantic.text.graphic.code,
        fontSizes: theme.mantine.fontSizes,
      }),
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
      x,
      y: 538,
      anchor: index === 0 ? "start" : index === 1 ? "middle" : "end",
      width: index === 1 ? 416 : 208,
      availableBounds: {
        x: index === 0 ? 64 : index === 1 ? 272 : 688,
        y: 495,
        width: index === 1 ? 416 : 208,
        height: 600 - 495,
      },
    };
  });
}
