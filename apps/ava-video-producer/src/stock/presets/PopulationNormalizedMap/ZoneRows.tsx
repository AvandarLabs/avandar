import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getZoneRowsFromInput } from "./getZoneRowsFromInput";
import { ZoneRow } from "./ZoneRow";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; hasCount: boolean };

/** Named rows beside the map stay legible for arbitrarily small zones. */
export function ZoneRows({ input, ...state }: Readonly<Props>): ReactNode {
  const rows = getZoneRowsFromInput(input);
  const types = {
    name: useRoomyType({
      step: "3xs",
      rooms: rows.map(({ rooms }) => {
        return rooms.name;
      }),
    }),
    number: useRoomyType({
      step: "xl",
      rooms: rows.flatMap(({ rooms }) => {
        return [rooms.records, rooms.population];
      }),
    }),
    rate: useRoomyType({
      step: "xl",
      rooms: rows.map(({ rooms }) => {
        return rooms.rate;
      }),
    }),
  };
  return (
    <g>
      {rows.map((row, index) => {
        return (
          <ZoneRow key={row.zone.id} {...{ row, index, types }} {...state} />
        );
      })}
    </g>
  );
}
