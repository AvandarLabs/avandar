import { propEq } from "@avandar/utils";
import { getFitTextSizeFromSlot } from "../../primitives/FitText/getFitTextSizeFromSlot";
import { getRegistrationSceneTextSlots } from "./registrationTextSlots/getRegistrationSceneTextSlots";
import { getRegistrationSlotsWithClearance } from "./registrationTextSlots/getRegistrationSlotsWithClearance";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./CoordinateFrameRegistration.schema";

export type { RegistrationLabelSlot } from "./registrationTextSlots/getRegistrationSceneTextSlots";

/** Every registration string and local rectangle, independent of animation. */
export function getCoordinateFrameRegistrationTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): readonly TextSlot[] {
  const slots = getRegistrationSceneTextSlots(input, theme);
  const guarded = slots.map((slot) => {
    const nearShape =
      slot.slotId.startsWith("axes.") ||
      /^landmarks\.\d+\.(number|label)$/.test(slot.slotId);
    return nearShape && theme.semantic.sketch.shape.roughness
      ? { ...slot, unsupportedGeometry: "rough-shape" as const }
      : slot;
  });
  return getRegistrationSlotsWithClearance(guarded, input, theme);
}

/** Finds the same authored slot for the drawing consumer. */
export function getRegistrationTextSlot(
  slots: readonly TextSlot[],
  slotId: string,
): TextSlot {
  const slot = slots.find(propEq("slotId", slotId));
  if (!slot) {
    throw new Error(`Missing registration text slot ${slotId}`);
  }
  return slot;
}

/** Keeps LabelSlots tuple generation tied to the checked pure geometry. */
export function getRegistrationLabelTuples(
  slots: readonly TextSlot[],
): Array<[string, number, number, number, FitTextSize, number]> {
  return slots.map((slot) => {
    if (slot.policy === "single-line") {
      throw new Error(`Expected wrapped registration slot ${slot.slotId}`);
    }
    return [
      slot.text,
      slot.x,
      slot.y,
      slot.width,
      getFitTextSizeFromSlot(slot),
      slot.maxLines,
    ];
  });
}
