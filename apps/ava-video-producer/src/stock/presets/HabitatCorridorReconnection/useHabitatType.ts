import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./HabitatCorridorReconnection.schema";

/** One size each for names, for sizes on the plan and for the land balance. */
export type HabitatType = {
  label: RoomyType;
  amount: RoomyType;
  balance: RoomyType;
};

/** The narrowest column and the least height that each of them gets. */
const ROOMS = {
  corridor: { width: 134, maxLines: 5, y: 0, bottom: 72 },
  patch: { width: 200, maxLines: 5, y: 0, bottom: 46 },
  plan: { width: 164, maxLines: 5, y: 0, bottom: 44 },
  decision: { width: 330, maxLines: 5, y: 0, bottom: 34 },
  barrier: { width: 230, maxLines: 5, y: 0, bottom: 30 },
  part: { width: 284, maxLines: 5, y: 0, bottom: 20 },
  amount: { width: 170, maxLines: 1, y: 0, bottom: 6 },
  balance: { width: 300, maxLines: 1, y: 0, bottom: 6 },
};

/** Every name, in the room it has at the usual size. */
function _getLabelRooms({
  copy,
  corridor,
  decision,
  patches,
}: Readonly<Input>): LabelRoom[] {
  return [
    { ...ROOMS.corridor, text: corridor.label },
    ...patches.map(({ label }) => {
      return { ...ROOMS.patch, text: label };
    }),
    { ...ROOMS.plan, text: copy.crossing },
    { ...ROOMS.plan, text: copy.traversal },
    { ...ROOMS.barrier, text: copy.barrier },
    { ...ROOMS.decision, text: decision.actorLabel },
    { ...ROOMS.decision, text: decision.actionLabel },
    { ...ROOMS.part, text: copy.habitat },
    { ...ROOMS.part, text: copy.otherLand },
  ];
}

/** The sizes of all words of the plan, so that alike things look alike. */
export function useHabitatType(input: Readonly<Input>): HabitatType {
  const { copy, corridor, landBoundaryHa, patches } = input;
  const size = `${corridor.lengthM} × ${corridor.widthM} ${copy.lengthUnit}`;
  return {
    label: useRoomyType({
      step: "3xs",
      rooms: _getLabelRooms(input),
    }),
    amount: useRoomyType({
      step: "md",
      rooms: [
        size,
        ...patches.map(({ areaHa }) => {
          return `${areaHa} ${copy.areaUnit}`;
        }),
      ].map((text) => {
        return { ...ROOMS.amount, text };
      }),
    }),
    balance: useRoomyType({
      step: "xs",
      rooms: [
        {
          ...ROOMS.balance,
          text: `${landBoundaryHa} + ${landBoundaryHa} ${copy.areaUnit}`,
        },
      ],
    }),
  };
}
