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
  numSites: number;
  x: number;
  accent: string;
  words: LabelRoom;
  unit: LabelRoom;
  types: { words: RoomyType; unit: RoomyType };
};

/** The room of the mark before the words. */
const INDENT = 20;
/** The mark before the words: how large it is, and what it lies on. */
const MARK = { radius: 6.5, on: "ground" } as const;

/** One count between its words and its unit, after the mark it stands for. */
export function SampleTotal({
  field,
  path,
  numSites,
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
          {...{ ...MARK, accent }}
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
        {numSites}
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
