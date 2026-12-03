import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
/** Translates an intrinsic label and its optional rectangle as one pose. */
export function getPosedOrbitalBodyLabelSlot(
  slot: SingleLineTextSlot,
  position: Readonly<{ x: number; y: number }>,
): SingleLineTextSlot {
  return {
    ...slot,
    x: slot.x + position.x,
    y: slot.y + position.y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + position.x,
          y: slot.availableBounds.y + position.y,
        }
      : undefined,
  };
}
