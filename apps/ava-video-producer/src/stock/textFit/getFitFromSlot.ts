import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "./textFit.types";

/**
 * Derives a collector hint from a slot a layout helper already computes to
 * place the text. Lets a renderer keep one geometry helper and drop the
 * preset-wide slot list and its context.
 */
export function getFitFromSlot(slot: TextSlot): TextFitHint {
  return {
    item: slot.item,
    slotId: slot.slotId,
    fieldPath: slot.fieldPath,
    width: slot.width,
    bounds: slot.availableBounds,
    envelopeTexts: slot.envelopeTexts,
    unsupportedGeometry: slot.unsupportedGeometry,
    ...(slot.policy === "single-line"
      ? {
          classicReference: slot.classicReference,
          classicValidation: slot.classicValidation ?? { policy: "width-only" },
        }
      : {}),
  };
}
