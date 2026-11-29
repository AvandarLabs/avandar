import { propEq } from "@avandar/utils";
import type {
  SingleLineTextSlot,
  TextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Requires a declared literal slot before NodeTraversal paints its copy. */
export function getNodeTraversalSingleLineSlot(
  slots: readonly TextSlot[],
  slotId: string,
): SingleLineTextSlot {
  const slot = slots.find(propEq("slotId", slotId));
  if (!slot || slot.policy !== "single-line") {
    throw new Error(`Missing traversal slot: ${slotId}`);
  }
  return slot;
}
