import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  getEyebrowTextSlot,
  getCaptionTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import { getOrbitalBodyLabelSlot } from "./getOrbitalBodyLabelSlot";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { OrbitalSystemInput } from "./OrbitalSystem.schema";

/** All orbital strings. Body slots stay local and never reflow by frame. */
export function getOrbitalSystemTextSlots({
  input,
  theme,
}: StockTextSlotContext<OrbitalSystemInput>): readonly SingleLineTextSlot[] {
  const copy = LEGACY_DISPLAY_COPY["orbital-system"];
  return [
    getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.orbitalSystem,
      }),
      identity: {
        item: "orbital-system",
        slotId: "header.orbitalSystem",
        fieldPath: ["displayCopy", "orbitalSystem"],
        tokenPath: "text.graphic.eyebrow",
      },
    }),
    ...input.bodies.map((body, index) => {
      return getOrbitalBodyLabelSlot({ label: body.label, index, theme });
    }),
    getCaptionTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.independentMotionSharedGravity,
      }),
      identity: {
        item: "orbital-system",
        slotId: "caption.independentMotionSharedGravity",
        fieldPath: ["displayCopy", "independentMotionSharedGravity"],
        tokenPath: "text.graphic.caption",
      },
    }),
  ];
}
