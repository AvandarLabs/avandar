import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { FractionRule } from "./FractionRule";
import { getUnitLineFromInput } from "./getUnitLineFromInput";
import { ASKED_LINES, ROW_COLUMNS } from "./getZoneRowsFromInput";
import { MAP_CUES } from "./mapCues";
import type { Input } from "./PopulationNormalizedMap.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; hasCount: boolean };

const KEY_LEFT = 40;

/** What the three numbers of a row stand for, in the order they appear. */
function _getRooms(input: Input) {
  const word = { width: 580, maxLines: ASKED_LINES };
  return {
    records: { ...word, text: input.copy.records, y: 500, bottom: 508 },
    population: { ...word, text: input.copy.population, y: 532, bottom: 548 },
    unit: {
      text: getUnitLineFromInput(input),
      width: 260,
      maxLines: 8,
      y: 494,
      bottom: 598,
    },
  };
}

/** The key of the rows: records over people, and what a rate is given for. */
export function FractionKey({
  input,
  frame,
  hasCount,
}: Readonly<Props>): ReactNode {
  const rooms = _getRooms(input);
  const type = useRoomyType({ step: "3xs", rooms: Object.values(rooms) });
  return (
    <g>
      <RoomyLabel
        {...rooms.records}
        x={KEY_LEFT}
        type={type}
        fit={{ slotId: "copy.records", fieldPath: ["copy", "records"] }}
      />
      <CueFadeIn
        frame={frame}
        cue={MAP_CUES.people}
        last={MAP_CUES.peopleLast}
        step="reveal"
      >
        {hasCount ? (
          <FractionRule id="key" x1={KEY_LEFT} x2={620} y={513} />
        ) : undefined}
        <RoomyLabel
          {...rooms.population}
          x={KEY_LEFT}
          type={type}
          fit={{ slotId: "copy.population", fieldPath: ["copy", "population"] }}
        />
      </CueFadeIn>
      {frame >= MAP_CUES.rates ? (
        <RoomyLabel
          {...rooms.unit}
          x={ROW_COLUMNS.rate}
          type={type}
          fit={{ slotId: "key.unit", fieldPath: ["copy", "per"] }}
        />
      ) : undefined}
    </g>
  );
}
