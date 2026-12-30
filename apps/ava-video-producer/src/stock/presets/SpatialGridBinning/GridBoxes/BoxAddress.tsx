import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { BOX_ROOMS, ONE_LINE } from "../gridPlaces.constants";
import type { GridBox } from "../useGridScene/makeGridSceneFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { box: GridBox; ink: string };

/** From the address to the room of the count. */
const GAP = 6;

/** Where a box is, by its column along X and its row along Y. */
export function BoxAddress({
  box: { cell, column, row, place },
  ink,
}: Readonly<Props>): ReactNode {
  const { addressLeft, addressY, countRight, countWidth, addressBottom } =
    BOX_ROOMS;
  const address = {
    text: `X${column + 1} · Y${row + 1}`,
    width: place.width - addressLeft - GAP - countWidth - countRight,
    maxLines: ONE_LINE,
    y: place.y + addressY,
    bottom: place.y + addressBottom,
  };
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms: [address] });
  return (
    <LabelInRoom
      {...{ ...address, fontSize, y: address.y + drop }}
      x={place.x + addressLeft}
      color={ink}
      fit={{ slotId: `cells.${cell}.coordinates`, fieldPath: ["grid"] }}
    />
  );
}
