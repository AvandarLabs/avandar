import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Room = Omit<LabelRoom, "text"> & { x: number };

type Props = {
  source: "invoice" | "reference";
  name: string;
  amount: string;
  rooms: { name: Room; amount: Room };
};

/** The name of a source and its exact amount, each on the end of its room. */
export function AmountWords({
  source,
  name,
  amount,
  rooms,
}: Readonly<Props>): ReactNode {
  const nameRoom = { ...rooms.name, text: name };
  const amountRoom = { ...rooms.amount, text: amount };
  const nameType = useFittingType({ step: "3xs", rooms: [nameRoom] });
  const amountType = useFittingType({ step: "md", rooms: [amountRoom] });
  return (
    <g>
      <PlacedLabel
        {...nameRoom}
        type={nameType}
        fit={{ slotId: `${source}.name`, fieldPath: ["copy", source] }}
      />
      <PlacedLabel
        {...amountRoom}
        type={amountType}
        fit={{
          slotId: `${source}.amount`,
          fieldPath: [source, "unitPriceMinor"],
        }}
      />
    </g>
  );
}
