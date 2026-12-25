import { prop } from "@avandar/utils";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import type {
  LabelRoom,
  RoomyType,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./OrderedLockAcquisition.schema";

/** The room of each kind of label, from the upper edge of what it names. */
export const LOCK_ROOMS = {
  /** An operation, left of its strip and above the list of its order. */
  operation: { y: 10, bottom: 82, width: 245, maxLines: 3 },
  /** A resource on its tray, left of its key and above its ID. */
  tray: { y: 17, bottom: 60, width: 190, maxLines: 3 },
  /** A resource on a tile, above its ID. */
  tile: { y: 20, bottom: 70, width: 176, maxLines: 3 },
} as const satisfies Record<string, Omit<LabelRoom, "text">>;

/** The size of each kind of label, as far as the theme's has room. */
export function useLockLabelTypes({
  operations,
  resources,
}: Readonly<Pick<Input, "operations" | "resources">>): Record<
  keyof typeof LOCK_ROOMS,
  RoomyType
> {
  const names = resources.map(prop("label"));
  const operation = useRoomyType({
    step: "xl",
    rooms: operations.map(({ label }) => {
      return { ...LOCK_ROOMS.operation, text: label };
    }),
  });
  const tray = useRoomyType({
    step: "xs",
    rooms: names.map((text) => {
      return { ...LOCK_ROOMS.tray, text };
    }),
  });
  const tile = useRoomyType({
    step: "xs",
    rooms: names.map((text) => {
      return { ...LOCK_ROOMS.tile, text };
    }),
  });
  return { operation, tray, tile };
}
