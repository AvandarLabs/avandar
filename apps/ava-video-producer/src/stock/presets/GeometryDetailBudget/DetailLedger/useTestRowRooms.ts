import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { TEST_ROWS } from "../detailPlaces.constants";
import { getComparisonFromDistance } from "../getComparisonFromDistance";
import type {
  LabelRoom,
  RoomyType,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { DetailTest } from "../getDetailStateFromInput";

/** The words of one test in the list, and the size they have in common. */
export type TestRowRooms = {
  /** The stretch of the line that is tested. */
  chord: LabelRoom;
  /** The number of the point farthest from the chord. */
  number: LabelRoom;
  /** How far away that point is. */
  distance: LabelRoom;
  /** The tolerance, after the sign that says what the test found. */
  verdict: LabelRoom;
  /** The size of all of them. */
  type: RoomyType;
};

const { verdictX, right, pitch } = TEST_ROWS;

/** What one row of the list says, and where. */
export function useTestRowRooms({
  test: { start, end, farthest, distance },
  index,
  tolerance,
}: Readonly<{
  test: DetailTest;
  index: number;
  tolerance: number;
}>): TestRowRooms {
  const y = TEST_ROWS.y + index * pitch;
  const { figure, verdict } = getComparisonFromDistance({
    distance,
    tolerance,
  });
  const room = { maxLines: 1, y, bottom: y + 9 };
  const rooms = {
    chord: { ...room, text: `${start + 1} → ${end + 1}`, width: 98 },
    number: { ...room, text: String(farthest + 1), width: 26 },
    distance: { ...room, text: figure, width: 108 },
    verdict: { ...room, text: verdict, width: right - verdictX },
  };
  const type = useRoomyType({ step: "xs", rooms: Object.values(rooms) });
  return { ...rooms, type };
}
