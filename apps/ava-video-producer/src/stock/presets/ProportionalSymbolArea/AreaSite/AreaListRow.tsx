import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { AREA_LIST, TAG_ROOM } from "../areaPlaces.constants";
import { AreaTag } from "../AreaTag";
import type { Input } from "../ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

type Props = {
  site: Input["sites"][number];
  index: number;
  /** Whether its tiles stand in this row. */
  hasTilesInList: boolean;
};

/** The room for the name and for the value of one row. */
function _getRowRooms({ site, index, hasTilesInList }: Readonly<Props>) {
  const { y, width, rowHeight, toValue } = AREA_LIST;
  const top = y + index * rowHeight;
  const middle = top + toValue;
  return {
    middle,
    name: {
      text: `#${index + 1} · ${site.label}`,
      y: top,
      width,
      maxLines: 1,
      bottom: top + (hasTilesInList ? 7 : 10),
    },
    value: {
      text: String(site.value),
      y: middle + 7,
      width: TAG_ROOM.width,
      maxLines: 1,
      bottom: middle + TAG_ROOM.height,
    },
  };
}

/** One site of the list: its number and name over its value. */
export function AreaListRow({
  site,
  index,
  hasTilesInList,
}: Readonly<Props>): ReactNode {
  const { x } = AREA_LIST;
  const { name, value, middle } = _getRowRooms({ site, index, hasTilesInList });
  const nameType = useRoomyType({ step: "xs", rooms: [name] });
  const { fontSize } = useRoomyType({ step: "2xl", rooms: [value] });
  return (
    <g>
      <LabelInRoom
        {...{ ...name, x }}
        y={name.y + nameType.drop}
        fontSize={nameType.fontSize}
        fit={{
          slotId: `sites.${index}.label`,
          fieldPath: ["sites", index, "label"],
        }}
      />
      <AreaTag
        {...{ x, fontSize, text: value.text, y: middle }}
        anchor="start"
        fit={{
          slotId: `sites.${index}.value`,
          fieldPath: ["sites", index, "value"],
        }}
      />
    </g>
  );
}
