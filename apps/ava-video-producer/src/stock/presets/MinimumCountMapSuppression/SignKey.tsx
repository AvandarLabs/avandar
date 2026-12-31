import { prop } from "@avandar/utils";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { CellSign } from "./CellSign/CellSign";
import { CARD } from "./suppressionPlaces.constants";
import type { Input } from "./MinimumCountMapSuppression.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "labels">;

/** Under the public cells: the words, and the signs to the left of them. */
const KEY = {
  signX: CARD.publicX - 28,
  labelX: CARD.publicX,
  width: 400,
  y: 494,
  rowHeight: 35,
};
/** The room of the words, from the middle of their sign. */
const WORDS = { y: 5, bottom: 21 };

const SIGNS = ["suppressed", "zero", "missing"] as const;

/** What each sign on the public side means. */
export function SignKey({ labels }: Readonly<Props>): ReactNode {
  const rows = SIGNS.map((status, index) => {
    const y = KEY.y + index * KEY.rowHeight;
    return {
      ...{ status, y },
      room: {
        text: labels[status],
        width: KEY.width,
        maxLines: 3,
        y: y + WORDS.y,
        bottom: y + WORDS.bottom,
      },
    };
  });
  const type = useRoomyType({
    step: "3xs",
    rooms: rows.map(prop("room")),
  });
  return (
    <g data-sign-key>
      {rows.map(({ status, y, room }) => {
        const fieldPath = ["labels", status];
        return (
          <g key={status}>
            <CellSign
              {...{ status, y }}
              x={KEY.signX}
              fit={{ slotId: "key.zero", fieldPath }}
            />
            <RoomyLabel
              {...{ ...room, type }}
              x={KEY.labelX}
              fit={{ slotId: `labels.${status}`, fieldPath }}
            />
          </g>
        );
      })}
    </g>
  );
}
