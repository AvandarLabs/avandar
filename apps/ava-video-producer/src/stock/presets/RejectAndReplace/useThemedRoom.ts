import { useRoomAtThemeStep } from "../../primitives/LabelInRoom/useRoomAtThemeStep";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";

/** The step of the type scale that each size of this graphic stands for. */
const STEPS = { 14: "xs", 16: "md", 18: "xl", 24: "6xl" } as const;

/** A label's room, at a size that is a step of the type scale. */
export type ThemedRoom = LabelRoom & { fontSize: keyof typeof STEPS };

/** A label's room at the size the theme gives its step of the type scale. */
export function useThemedRoom(room: Readonly<ThemedRoom>): LabelRoom {
  const step = STEPS[room.fontSize];
  return useRoomAtThemeStep({ room, step, item: "reject-and-replace" });
}
