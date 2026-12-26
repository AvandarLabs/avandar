import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DAY_NAMES, UNKNOWN_NAME } from "../clusterPlaces.constants";
import { ColumnName } from "./ColumnName";
import { getDayNameRooms, NAME_GAP } from "./getDayNameRooms";
import { getNameWidth } from "./getNameWidth";
import type { ChartColumn } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

type Props = { columns: readonly ChartColumn[] };

/** The name of each day under its own column, and that of the unknown ones. */
export function DayNames({ columns }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { fontSize, drop } = useRoomyType({
    step: "3xs",
    rooms: columns.map(({ binId, label, width }) => {
      return {
        ...(binId === null ? UNKNOWN_NAME : DAY_NAMES),
        text: label,
        width: width - NAME_GAP,
      };
    }),
  });
  const { label, x, width: column } = columns[columns.length - 1];
  const unknown = { ...UNKNOWN_NAME, text: label, width: column - NAME_GAP };
  return (
    <g>
      {getDayNameRooms({ role, fontSize, columns }).map((room, index) => {
        return (
          <ColumnName
            key={columns[index].binId}
            {...{ ...room, fontSize }}
            y={room.y + drop}
            anchor="middle"
            fit={{
              slotId: `timeBins.${index}.label`,
              fieldPath: ["timeBins", index, "label"],
            }}
          />
        );
      })}
      <ColumnName
        {...{ ...unknown, x, fontSize }}
        y={unknown.y + drop}
        width={getNameWidth({ ...unknown, role, fontSize })}
        anchor="middle"
        fit={{ slotId: "copy.unknown", fieldPath: ["copy", "unknown"] }}
      />
    </g>
  );
}
