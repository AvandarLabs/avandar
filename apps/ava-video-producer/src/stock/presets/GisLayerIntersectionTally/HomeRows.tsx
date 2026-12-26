import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { usePaintedWidth } from "../../primitives/RoomyLabel/usePaintedWidth";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { HomeRow } from "./HomeRow";
import { LAYER_CUES } from "./layerCues.constants";
import { HOME_ROWS } from "./layerPlaces.constants";
import type { LabelRoom } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Home } from "./getHomesFromInput";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  homes: readonly Home[];
  frame: number;
  accent: string;
  /** What the amounts are counted in. */
  unit: { text: string; field: Input["measure"] };
};

/** Between the longest name and the amounts. */
const COLUMN_GAP = 24;
/** The room of an amount, which has one digit. */
const AMOUNT_WIDTH = 24;

/** The unit that the amounts under it are counted in. */
function _getUnitRoom(text: string): LabelRoom {
  return { text, width: 340, maxLines: 3, y: 137, bottom: 166 };
}

function _getRooms(homes: readonly Home[]): LabelRoom[] {
  return homes.map(({ label }, index) => {
    const y = HOME_ROWS.y + index * HOME_ROWS.pitch;
    return { text: label, width: 282, maxLines: 1, y: y + 4, bottom: y + 13 };
  });
}

/**
 * The homes by number and name. The chosen ones say what each of them adds,
 * right after the names and under the unit it is counted in.
 */
export function HomeRows({
  homes,
  frame,
  accent,
  unit,
}: Readonly<Props>): ReactNode {
  const { namesX, right } = HOME_ROWS;
  const rooms = _getRooms(homes);
  const head = _getUnitRoom(unit.text);
  const type = useRoomyType({ step: "3xs", rooms });
  const headType = useRoomyType({ step: "3xs", rooms: [head] });
  const namesWidth = usePaintedWidth({ rooms, type });
  const headWidth = usePaintedWidth({ rooms: [head], type: headType });
  const amountX = Math.min(
    namesX + namesWidth + COLUMN_GAP,
    right - AMOUNT_WIDTH,
  );
  const isAnswered = frame >= LAYER_CUES.chosen;
  const hasAmounts = homes.some(({ isChosen }) => {
    return isChosen;
  });
  return (
    <g>
      {isAnswered && hasAmounts ? (
        <RoomyLabel
          {...head}
          x={Math.min(amountX, right - headWidth)}
          type={headType}
          fit={{ slotId: "amounts.unit", fieldPath: ["copy", unit.field] }}
        />
      ) : undefined}
      {homes.map((home, index) => {
        return (
          <HomeRow
            key={home.id}
            {...{ home, index, accent, type }}
            room={rooms[index]}
            amountRoom={{ x: amountX, width: AMOUNT_WIDTH }}
            isAnswered={isAnswered && home.isChosen}
          />
        );
      })}
    </g>
  );
}
