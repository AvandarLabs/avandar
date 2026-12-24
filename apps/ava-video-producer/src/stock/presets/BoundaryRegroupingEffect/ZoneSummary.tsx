import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FOOTPRINT_WIDTH, getZoneRooms } from "./getZoneRooms";
import { GROUPING_CUES } from "./groupingCues";
import { TABLES } from "./groupingPlaces";
import { ZoneFootprint } from "./ZoneFootprint";
import { ZoneNumbers } from "./ZoneNumbers";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { getGroupingFromCells } from "./getGroupingFromCells";
import type { ReactNode } from "react";

/** The type of each kind of label, the same in both tables. */
export type SummaryTypes = Record<"label" | "fraction" | "value", RoomyType>;

type Props = {
  input: Input;
  zone: ReturnType<typeof getGroupingFromCells>[number];
  grouping: 0 | 1;
  frame: number;
  color: string;
  /** The opacity of the shapes. Words are always whole. */
  emphasis: number;
  types: SummaryTypes;
};

/** A zone's row: which squares it has, and what they add up to. */
export function ZoneSummary(props: Readonly<Props>): ReactNode {
  const { input, zone, grouping, frame, color, emphasis, types } = props;
  const rooms = getZoneRooms({ zone, input });
  const x = TABLES.x[grouping];
  const path = ["groupings", grouping, "zones", zone.zoneIndex];
  return (
    <g>
      <g opacity={emphasis}>
        <ZoneFootprint
          cells={input.cells}
          cellIds={zone.cellIds}
          {...{ x, color }}
          y={rooms.label.y - 9}
        />
      </g>
      <RoomyLabel
        {...rooms.label}
        x={x + FOOTPRINT_WIDTH}
        type={types.label}
        fit={{
          slotId: `${path.join(".")}.label`,
          fieldPath: [...path, "label"],
        }}
      />
      <CueFadeIn
        frame={frame}
        cue={grouping === 0 ? 0 : GROUPING_CUES.nextValues}
        last={grouping === 0 ? 0 : GROUPING_CUES.settled}
        step="reveal"
        data-zone-summary={zone.id}
        data-records={zone.records}
        data-population={zone.population}
        data-value={zone.value}
      >
        <ZoneNumbers {...{ rooms, x, types, path }} />
      </CueFadeIn>
    </g>
  );
}
