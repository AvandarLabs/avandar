import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DAY_NAMES, UNKNOWN_NAME } from "../clusterPlaces.constants";
import { ColumnName } from "./ColumnName";
import { getNameWidth } from "./getNameWidth";
import type { ChartColumn } from "../clusterScene/getChartFromInput";
import type { ReactNode } from "react";

type Props = { columns: readonly ChartColumn[] };

/** What two names side by side leave free between them. */
const NAME_GAP = 2;

/** The name of each day under its own column, and that of the unknown ones. */
export function DayNames({ columns }: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const names = columns.map(({ binId, label, x, width }, index) => {
    const isUnknown = binId === null;
    return {
      ...{ text: label, x, width: width - NAME_GAP },
      ...(isUnknown ? UNKNOWN_NAME : DAY_NAMES),
      fit: isUnknown
        ? { slotId: "copy.unknown", fieldPath: ["copy", "unknown"] }
        : {
            slotId: `timeBins.${index}.label`,
            fieldPath: ["timeBins", index, "label"],
          },
    };
  });
  const { fontSize, drop } = useRoomyType({ step: "3xs", rooms: names });
  return (
    <g>
      {names.map(({ y, width, ...name }) => {
        return (
          <ColumnName
            key={name.fit.slotId}
            {...{ ...name, fontSize }}
            y={y + drop}
            width={getNameWidth({ ...name, role, fontSize, width })}
            anchor="middle"
          />
        );
      })}
    </g>
  );
}
