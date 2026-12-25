import { Text } from "../../graphics-common/Text";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { BadgeOutline } from "./BadgeOutline";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  field: "selected" | "eligible" | "unsampled";
  /** The input field that the count comes from. */
  path: string;
  count: number;
  x: number;
  accent: string;
  words: LabelRoom;
  unit: LabelRoom;
  types: { words: RoomyType; unit: RoomyType };
};

/** The room of the mark before the words. */
const INDENT = 20;

/** One count between its words and its unit, after the mark it stands for. */
export function SampleTotal({
  field,
  path,
  count,
  x,
  accent,
  words,
  unit,
  types,
}: Readonly<Props>): ReactNode {
  const textX = x + INDENT;
  return (
    <g data-total={field}>
      {field === "eligible" ? undefined : (
        <BadgeOutline
          x={x + 8}
          y={words.y - 4}
          radius={6.5}
          accent={accent}
          isRinged={field === "selected"}
        />
      )}
      <RoomyLabel
        {...words}
        x={textX}
        type={types.words}
        fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
      />
      <Text
        x={textX}
        y={544}
        role="question"
        fit={{ slotId: `counts.${field}`, fieldPath: [path] }}
      >
        {count}
      </Text>
      <RoomyLabel
        {...unit}
        x={textX}
        type={types.unit}
        fit={{ slotId: `copy.unit.${field}`, fieldPath: ["copy", "unit"] }}
      />
    </g>
  );
}
