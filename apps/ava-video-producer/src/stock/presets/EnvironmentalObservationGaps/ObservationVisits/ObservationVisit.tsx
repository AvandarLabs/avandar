import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { ObservationBadge } from "../ObservationBadge";
import type { LabelStackRoom } from "../../../primitives/useLabelStacks/getLabelStackRooms/getLabelStackRooms";
import type { ReactNode } from "react";

type Props = {
  /** The place of the check in the input. */
  index: number;
  reading: string;
  label: string;
  /** The rooms of the reading and of the name. */
  rooms: readonly LabelStackRoom[];
  x: number;
};

const RADIUS = 8;
const INDENT = 26;

/** The number of a visit beside its reading, and its name under it. */
export function ObservationVisit({
  index,
  reading,
  label,
  rooms: [readingRoom, labelRoom],
  x,
}: Readonly<Props>): ReactNode {
  const slot = `fieldChecks.${index}`;
  const getFit = (field: "value" | "label") => {
    return {
      slotId: `${slot}.${field}`,
      fieldPath: ["fieldChecks", index, field],
    };
  };
  return (
    <g>
      <g data-ordinal={index}>
        <ObservationBadge
          x={x + RADIUS + 1}
          y={readingRoom.y - 4.5}
          radius={RADIUS}
          number={index + 1}
          fit={{ slotId: `${slot}.ordinal`, fieldPath: ["fieldChecks", index] }}
        />
      </g>
      <LabelInRoom
        {...readingRoom}
        text={reading}
        x={x + INDENT}
        fit={getFit("value")}
      />
      <LabelInRoom
        {...labelRoom}
        text={label}
        x={x + INDENT}
        fit={getFit("label")}
      />
    </g>
  );
}
