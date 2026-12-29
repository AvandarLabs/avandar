import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { FractionRule } from "./FractionRule";
import { ROW_COLUMNS } from "./getZoneRowsFromInput";
import { MAP_CUES } from "./mapCues";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { getZoneRowsFromInput } from "./getZoneRowsFromInput";
import type { ReactNode } from "react";

type Props = {
  row: ReturnType<typeof getZoneRowsFromInput>[number];
  index: number;
  frame: number;
  /** Whether the count still stands over the people. */
  hasCount: boolean;
  type: RoomyType;
};

function _getFit({
  index,
  field,
}: Readonly<{ index: number; field: "records" | "population" }>) {
  return {
    slotId: `zones.${index}.${field}`,
    fieldPath: ["zones", index, field],
  };
}

/** The count of a zone, the people it is divided by, and the line between. */
export function ZoneFraction({
  row,
  index,
  frame,
  hasCount,
  type,
}: Readonly<Props>): ReactNode {
  const number = { x: ROW_COLUMNS.fraction, anchor: "middle", type } as const;
  return (
    <g>
      {hasCount ? (
        <RoomyLabel
          {...row.rooms.records}
          {...number}
          y={row.countY}
          type={{ ...type, drop: 0 }}
          fit={_getFit({ index, field: "records" })}
        />
      ) : undefined}
      <CueFadeIn
        frame={frame}
        cue={MAP_CUES.people}
        last={MAP_CUES.peopleLast}
        step="reveal"
      >
        {hasCount ? (
          <FractionRule
            id={row.zone.id}
            x1={ROW_COLUMNS.fraction - 32}
            x2={ROW_COLUMNS.fraction + 32}
            y={row.ruleY}
          />
        ) : undefined}
        <RoomyLabel
          {...row.rooms.population}
          {...number}
          fit={_getFit({ index, field: "population" })}
        />
      </CueFadeIn>
    </g>
  );
}
