import { STOP_ROWS } from "./networkPlaces.constants";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { NetworkStop } from "./getNetworkStateFromInput";

/** The words of one row in the list of stops. */
export type StopRowRooms = {
  number: LabelRoom;
  name: LabelRoom;
  /** The time to the stop, against the budget where that is too short. */
  time: LabelRoom;
};

const { nameWidth, timeWidth, pitch } = STOP_ROWS;

/** What the row of a stop says, and where. */
export function getStopRowRooms({
  stop: { cost, label },
  index,
  budget,
}: Readonly<{
  stop: NetworkStop;
  index: number;
  budget: number;
}>): StopRowRooms {
  const y = STOP_ROWS.y + index * pitch;
  const line = { maxLines: 1, y, bottom: y + 14 };
  return {
    number: { ...line, text: String(index + 1), width: 18 },
    name: {
      text: label,
      width: nameWidth,
      maxLines: 3,
      y,
      bottom: y + pitch - 16,
    },
    time: {
      ...line,
      text: cost > budget ? `${cost} > ${budget}` : String(cost),
      width: timeWidth,
    },
  };
}
