import { useTypeAtThemeStep } from "../../primitives/RoomyLabel/useTypeAtThemeStep";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";

/** The sizes this graphic is laid out for, by step of the type scale. */
const SIZES = {
  "3xs": 12,
  xs: 14,
  md: 16,
  xl: 18,
  "2xl": 20,
} as const;

/** The size the theme gives a step, for labels that belong together. */
export function useThemedType({
  step,
  rooms,
}: Readonly<{
  step: keyof typeof SIZES;
  rooms: readonly LabelRoom[];
}>): RoomyType {
  return useTypeAtThemeStep({
    step,
    rooms,
    usualSize: SIZES[step],
    item: "specimen-aliquot-balance",
  });
}
