import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { ROW_COLUMNS } from "./getZoneRowsFromInput";
import { MAP_CUES } from "./mapCues";
import { ZoneFraction } from "./ZoneFraction";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { getZoneRowsFromInput } from "./getZoneRowsFromInput";
import type { ReactNode } from "react";

type Props = {
  row: ReturnType<typeof getZoneRowsFromInput>[number];
  index: number;
  frame: number;
  hasCount: boolean;
  /** The type of each kind of label, the same in every row. */
  types: Record<"name" | "number" | "rate", RoomyType>;
};

/** A zone's name with its count over its people, and the rate they come to. */
export function ZoneRow(props: Readonly<Props>): ReactNode {
  const { types, ...fraction } = props;
  const { row, index, frame } = props;
  return (
    <g data-fraction-zone={row.zone.id}>
      <RoomyLabel
        {...row.rooms.name}
        x={ROW_COLUMNS.name}
        type={{ ...types.name, drop: 0 }}
        fit={{
          slotId: `zones.${index}.label`,
          fieldPath: ["zones", index, "label"],
        }}
      />
      <ZoneFraction {...fraction} type={types.number} />
      {frame >= MAP_CUES.rates ? (
        <RoomyLabel
          {...row.rooms.rate}
          x={ROW_COLUMNS.rate}
          type={types.rate}
          fit={{
            slotId: `zones.${index}.currentRate`,
            fieldPath: ["zones", index, "records"],
          }}
        />
      ) : undefined}
    </g>
  );
}
