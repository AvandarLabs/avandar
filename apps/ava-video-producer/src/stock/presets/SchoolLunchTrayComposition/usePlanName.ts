import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SchoolLunchTrayComposition.schema";

/** The column of a name, from the left edge of its row. */
const NAME = { x: 38, xAfterNumber: 54, end: 210 };

type Options = {
  component: Input["plannedComponents"][number];
  index: number;
  isNumbered: boolean;
  line: { y: number; fontSize: RoomyType["fontSize"]; bottom: number };
  x: number;
};

/** The name of a component, after its number if there is one. */
export function usePlanName({
  component,
  index,
  isNumbered,
  line,
  x,
}: Readonly<Options>): ReturnType<typeof useLabelInRoom> {
  const start = isNumbered ? NAME.xAfterNumber : NAME.x;
  return useLabelInRoom({
    ...line,
    x: x + start,
    width: NAME.end - start,
    maxLines: 3,
    text: component.label,
    fit: {
      slotId: `legend.${index}.label`,
      fieldPath: ["plannedComponents", index, "label"],
    },
  });
}
