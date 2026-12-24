import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { AREA_LIST, AREA_MAP } from "./areaPlaces.constants";
import type { Input } from "./ProportionalSymbolArea.schema";
import type { ReactNode } from "react";

/** The title, and a heading over the map and over the list. */
export function AreaHeadings({
  copy: { context, before, after },
}: Readonly<Pick<Input, "copy">>): ReactNode {
  const column = { maxLines: 3, y: 76, bottom: 138 };
  const { x: mapX, size } = AREA_MAP;
  const { x: listX, width } = AREA_LIST;
  const title = { maxLines: 1, y: 28, bottom: 58, width: 864 };
  const headings = [
    { id: "context", text: context, x: mapX, ...title },
    { id: "before", text: before, x: mapX, width: size, ...column },
    { id: "after", text: after, x: listX, width, ...column },
  ];
  const type = useRoomyType({ step: "xs", rooms: headings });
  return headings.map(({ id, ...heading }) => {
    return (
      <RoomyLabel
        key={id}
        {...{ ...heading, type }}
        fit={{ slotId: `copy.${id}`, fieldPath: ["copy", id] }}
      />
    );
  });
}
