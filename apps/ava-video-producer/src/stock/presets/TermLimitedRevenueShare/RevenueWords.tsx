import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { LEGEND, WORD_ROOMS } from "./revenueLayout.constants";
import { PARTS, usePartColors } from "./usePartColors";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./TermLimitedRevenueShare.schema";
import type { RevenueType } from "./useRevenueType";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string; type: RevenueType };

type PlacedText = {
  text: string;
  room: {
    x: number;
    y: number;
    width: number;
    maxLines: number;
    bottom: number;
  };
  size: RoomyType;
  fieldPath: TextFitHint["fieldPath"];
};

function _listTexts({
  input,
  type,
}: Readonly<Omit<Props, "accent">>): PlacedText[] {
  const { arrangement, money, copy } = input;
  const { title, unit, receipts, example } = WORD_ROOMS;
  return [
    {
      text: arrangement.label,
      room: title,
      size: type.title,
      fieldPath: ["arrangement", "label"],
    },
    {
      text: money.unitLabel,
      room: unit,
      size: type.words,
      fieldPath: ["money", "unitLabel"],
    },
    {
      text: copy.receipts,
      room: receipts,
      size: type.words,
      fieldPath: ["copy", "receipts"],
    },
    {
      text: copy.example,
      room: example,
      size: type.notes,
      fieldPath: ["copy", "example"],
    },
    ...PARTS.map((part, index) => {
      const x = LEGEND.x + index * LEGEND.step + LEGEND.name.x;
      return {
        text: copy[part],
        room: { ...LEGEND.name, x },
        size: type.notes,
        fieldPath: ["copy", part],
      };
    }),
  ];
}

/** What the picture is about, and the key to the parts of the bars. */
export function RevenueWords({
  input,
  accent,
  type,
}: Readonly<Props>): ReactNode {
  const colors = usePartColors(accent);
  return (
    <g>
      {PARTS.map((part, index) => {
        return (
          <rect
            key={part}
            x={LEGEND.x + index * LEGEND.step}
            y={LEGEND.y}
            width={LEGEND.swatch}
            height={LEGEND.swatch}
            fill={colors[index]}
          />
        );
      })}
      {_listTexts({ input, type }).map(({ text, room, size, fieldPath }) => {
        const slotId = fieldPath?.join(".") ?? text;
        return (
          <LabelInRoom
            key={slotId}
            {...room}
            text={text}
            y={room.y + size.drop}
            fontSize={size.fontSize}
            fit={{ slotId, fieldPath }}
          />
        );
      })}
    </g>
  );
}
