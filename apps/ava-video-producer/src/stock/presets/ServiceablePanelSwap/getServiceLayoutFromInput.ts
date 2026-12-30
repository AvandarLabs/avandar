import { propEq } from "@avandar/utils";
import type { Input } from "./ServiceablePanelSwap.schema";

/** Every part, inside the case and out of it. */
export const SERVICE_PART = {
  /** From its left edge to its right one. */
  width: 128,
  /** From its upper edge to its lower one. */
  height: 128,
  /** The upper edge of every part in the case. */
  slotY: 235,
  /** The upper edge of a part that stands below the case. */
  floorY: 408,
} as const;

/** The case around the parts. */
export const SERVICE_CASE = {
  /** Its upper edge. */
  top: 205,
  /** Its lower edge, where the slot of the replaced part is open. */
  bottom: 379,
  /** From its sides to the first and the last part. */
  padding: 28,
  /** From a part to the ends of the opening below it. */
  gap: 10,
} as const;

/** The left edges of the places below the case. */
export const SERVICE_PLACES = {
  /** Where the old part goes. */
  removed: 28,
  /** Where the new part waits. */
  arriving: 806,
} as const;

/** From the left edge of a part in the case to that of the next. */
const PITCH = 144;
/**
 * The middle of the case. With four parts it leaves the worker room to pass
 * between the last part and the new one, and the first part and the old one.
 */
const MIDDLE = 476;

/** Where the parts stand in the case, and which one is replaced. */
export type ServiceLayout = {
  targetIndex: number;
  /** The left edge of the replaced part's slot. */
  slotX: number;
  /** The left edges of all slots, in order. */
  slots: number[];
};

/** The slots of a case with these parts, centered between the two places. */
export function getServiceLayoutFromInput({
  modules,
  replacement: { targetModuleId },
}: Readonly<Pick<Input, "modules" | "replacement">>): ServiceLayout {
  const width = (modules.length - 1) * PITCH + SERVICE_PART.width;
  const slots = modules.map((_module, index) => {
    return MIDDLE - width / 2 + index * PITCH;
  });
  const targetIndex = modules.findIndex(propEq("id", targetModuleId));
  return { targetIndex, slots, slotX: slots[targetIndex] };
}
