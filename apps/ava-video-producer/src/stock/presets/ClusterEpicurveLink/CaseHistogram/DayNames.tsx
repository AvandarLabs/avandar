import { useMemo } from "react";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DAY_NAMES, UNKNOWN_NAME } from "../clusterPlaces.constants";
import { ColumnName } from "./ColumnName";
import { getDayNameRooms } from "./getDayNameRooms";
import { LEAST_GAP } from "./nameRowHelpers";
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
        width: width - LEAST_GAP,
      };
    }),
  });
  const rooms = useMemo(() => {
    return getDayNameRooms({ role, fontSize, drop, columns });
  }, [role, fontSize, drop, columns]);
  return (
    <g>
      {rooms.map((room, index) => {
        const isUnknown = columns[index].binId === null;
        return (
          <ColumnName
            key={isUnknown ? "unknown" : `day-${index}`}
            {...{ ...room, fontSize }}
            anchor="middle"
            fit={
              isUnknown
                ? { slotId: "copy.unknown", fieldPath: ["copy", "unknown"] }
                : {
                    slotId: `timeBins.${index}.label`,
                    fieldPath: ["timeBins", index, "label"],
                  }
            }
          />
        );
      })}
    </g>
  );
}
