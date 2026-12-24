import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGroupingFromCells } from "./getGroupingFromCells";
import { getTitleRoomFromLabel } from "./getTitleRoomFromLabel";
import { TABLES } from "./groupingPlaces";
import { useZoneColors } from "./useZoneColors";
import { ZoneSummary, type SummaryTypes } from "./ZoneSummary";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

/** The type of every kind of label, the same in both tables. */
export type TableTypes = SummaryTypes & { title: RoomyType };

type Props = {
  input: Input;
  grouping: 0 | 1;
  frame: number;
  accent: string;
  /** The opacity of its shapes: whole while its borders are on the map. */
  emphasis: number;
  types: TableTypes;
};

/** One grouping's title and zones, in a column that is its own. */
export function GroupingTable({ types, ...table }: Readonly<Props>): ReactNode {
  const { input, grouping, accent, emphasis } = table;
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const colors = useZoneColors(accent);
  const { label } = input.groupings[grouping];
  const x = TABLES.x[grouping];
  return (
    <g data-table={grouping}>
      <RoomyLabel
        {...getTitleRoomFromLabel(label)}
        x={x}
        type={types.title}
        fit={{
          slotId: `groupings.${grouping}.label`,
          fieldPath: ["groupings", grouping, "label"],
        }}
      />
      <g opacity={emphasis}>
        <SteadyShape
          shape={{
            kind: "line",
            x1: x,
            y1: 134,
            x2: x + TABLES.width,
            y2: 134,
          }}
          profile={sketch.shape}
          stroke={color.text}
          strokeWidth={strokeWidth}
        />
      </g>
      {getGroupingFromCells({ input, index: grouping }).map((zone) => {
        return (
          <ZoneSummary
            key={zone.id}
            {...table}
            {...{ zone, types }}
            color={colors[zone.zoneIndex]}
          />
        );
      })}
    </g>
  );
}
