import { getEyebrowTextSlot } from "../../graphics-common/getSharedGraphicTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Authored bus heading keeps the historical 650px classic reference. */
export function getEventBusHeadingSlot({
  heading,
  theme,
}: GetEventBusHeadingSlotOptions): SingleLineTextSlot {
  return {
    ...getEyebrowTextSlot({
      theme,
      text: heading,
      identity: {
        item: "event-bus",
        slotId: "heading",
        fieldPath: ["heading"],
        tokenPath: "text.graphic.eyebrow",
      },
      availableBounds: {
        x: theme.semantic.layout.graphic.eyebrowOrigin.x ?? 0,
        y: 0,
        width: 650,
        height: 101,
      },
    }),
    width: 650,
    classicReference: { fontId: "arial", fontSize: 14 },
    classicValidation: undefined,
  };
}

type GetEventBusHeadingSlotOptions = Readonly<{
  heading: string;
  theme: ResolvedVideoTheme;
}>;
