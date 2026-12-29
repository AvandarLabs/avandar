import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = { copy: Input["copy"]; setback: number };

const WORDS_X = 84;
/** Between the words, the distance and its unit. */
const GAP = 12;
const RIGHT_EDGE = 920;
const LINE = { maxLines: 3, width: 300, y: 84, bottom: 119 } as const;

/** The distance with its words and its unit, side by side. */
export function DistanceLine({ copy, setback }: Readonly<Props>): ReactNode {
  const words = { ...LINE, text: copy.clearance };
  const value = { ...LINE, text: String(setback), width: 290, maxLines: 1 };
  const type = useRoomyType({ step: "3xs", rooms: [words] });
  const valueType = useRoomyType({ step: "md", rooms: [value] });
  const wordsWidth = usePaintedWidth({ rooms: [words], type });
  const valueWidth = usePaintedWidth({ rooms: [value], type: valueType });
  const valueX = WORDS_X + wordsWidth + GAP;
  const unitX = valueX + valueWidth + GAP;
  const unit = {
    ...LINE,
    text: copy.unit,
    width: Math.min(LINE.width, RIGHT_EDGE - unitX),
  };
  const unitType = useRoomyType({ step: "3xs", rooms: [unit] });
  return (
    <g>
      <RoomyLabel
        {...words}
        x={WORDS_X}
        type={type}
        fit={{ slotId: "copy.clearance", fieldPath: ["copy", "clearance"] }}
      />
      <RoomyLabel
        {...value}
        x={valueX}
        type={valueType}
        fit={{ slotId: "setback", fieldPath: ["setback"] }}
      />
      <RoomyLabel
        {...unit}
        x={unitX}
        type={unitType}
        fit={{ slotId: "copy.unit", fieldPath: ["copy", "unit"] }}
      />
    </g>
  );
}
