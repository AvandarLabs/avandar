import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./AquiferAllocationBalance.schema";

/** One size for all names of the diagram and one for all of its amounts. */
export type AquiferType = { label: RoomyType; amount: RoomyType };

/** The narrowest column and the least height that each of them gets. */
const LABEL_ROOM = { width: 172, maxLines: 5, y: 0, bottom: 35 };
const ACTOR_ROOM = { width: 176, maxLines: 5, y: 0, bottom: 48 };
const AMOUNT_ROOM = { width: 150, maxLines: 1, y: 0, bottom: 6 };

/** The sizes of names and amounts, so that alike things look alike. */
export function useAquiferType({
  copy,
  decision,
  ...input
}: Readonly<Input>): AquiferType {
  const { unit, disclaimer: _disclaimer, ...names } = copy;
  const amounts = [
    input.aquifer.initialM3,
    input.aquifer.diagramCapacityM3,
    ...Object.values(input.flows),
  ];
  return {
    label: useRoomyType({
      step: "3xs",
      rooms: [
        ...Object.values(names).map((text) => {
          return { ...LABEL_ROOM, text };
        }),
        { ...ACTOR_ROOM, text: decision.actorLabel },
      ],
    }),
    amount: useRoomyType({
      step: "md",
      rooms: amounts.map((amount) => {
        return { ...AMOUNT_ROOM, text: `+${amount} ${unit}` };
      }),
    }),
  };
}
