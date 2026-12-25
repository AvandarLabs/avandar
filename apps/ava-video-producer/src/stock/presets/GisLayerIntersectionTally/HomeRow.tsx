import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { HomeBadge } from "./HomeBadge";
import { HOME_ROWS } from "./layerPlaces.constants";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Home } from "./getHomesFromInput";
import type { ReactNode } from "react";

type Props = {
  home: Home;
  index: number;
  accent: string;
  room: LabelRoom;
  type: RoomyType;
  /** The column of the amounts. */
  amountRoom: { x: number; width: number };
  /** Whether it is ringed and shows its amount. */
  isAnswered: boolean;
};

/** A home's number and name, and what it adds once it is chosen. */
export function HomeRow({
  home: { id, amount },
  index,
  accent,
  room,
  type,
  amountRoom,
  isAnswered,
}: Readonly<Props>): ReactNode {
  return (
    <g data-household-caption={id}>
      <HomeBadge
        {...{ id, index, accent }}
        x={HOME_ROWS.x}
        y={HOME_ROWS.y + index * HOME_ROWS.pitch}
        isRinged={isAnswered}
        place="list"
      />
      <RoomyLabel
        {...room}
        x={HOME_ROWS.namesX}
        type={type}
        fit={{
          slotId: `households.${index}.label`,
          fieldPath: ["households", index, "label"],
        }}
      />
      {isAnswered ? (
        <g data-home-amount={id} data-amount={amount}>
          <RoomyLabel
            {...room}
            {...amountRoom}
            text={String(amount)}
            type={type}
            fit={{
              slotId: `households.${index}.amount`,
              fieldPath: ["households", index],
            }}
          />
        </g>
      ) : undefined}
    </g>
  );
}
