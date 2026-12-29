import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { ShadePattern } from "../ShadePattern";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { Input } from "../StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = {
  copy: Input["copy"];
  role: "existing" | "added" | "shaded" | "unshaded";
  /** How this shade is drawn on the bars. Sums have no pattern of their own. */
  pattern?: "existing" | "proposal" | "installed";
  /** The rooms of the name and the unit. */
  rooms: readonly LabelStackRoom[];
  x: number;
  /** Where the unit ends, right over the amounts. */
  bottom: number;
};

/** How far a pattern stands in front of its head. */
const PATTERN_OFFSET = 18;

/** What the amounts of one column are, and their unit. */
export function ShadeHead({
  copy,
  role,
  pattern,
  rooms,
  x,
  bottom,
}: Readonly<Props>): ReactNode {
  // Every head ends right over its amounts, however short it is.
  const drop = Math.max(0, bottom - rooms[1].bottom);
  const [name, unit] = rooms.map((room) => {
    return { ...room, x, y: room.y + drop, bottom: room.bottom + drop };
  });
  return (
    <>
      {pattern ? (
        <ShadePattern kind={pattern} x={x - PATTERN_OFFSET} baseline={name.y} />
      ) : undefined}
      <LabelInRoom
        {...name}
        text={copy[role]}
        fit={{ slotId: `copy.${role}`, fieldPath: ["copy", role] }}
      />
      <LabelInRoom
        {...unit}
        text={copy.unit}
        fit={{ slotId: `copy.${role}Unit`, fieldPath: ["copy", "unit"] }}
      />
    </>
  );
}
