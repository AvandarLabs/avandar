import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useCardInk } from "../../primitives/RoomyLabel/useCardInk";
import { SPINE_ROW_WORDS } from "./spineLayout.constants";
import { SpineLiteral } from "./SpineLiteral";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type Props = {
  entity: Input["entities"][number];
  index: number;
  type: RoomyType;
  /** The inside of the row. */
  container: TextFitContainer;
};

/** The name and the ID of a row, clear of the way of its sum. */
export function EntitySpineRowWords({
  entity: { id, label },
  index,
  type,
  container,
}: Readonly<Props>): ReactNode {
  const ink = useCardInk("surface");
  const { besideValue, bottom, idY, inset, maxLines, width, y } =
    SPINE_ROW_WORDS;
  const { left, top } = container;
  const getFit = (field: "id" | "label") => {
    const slotId = `entities.${index}.${field}`;
    return { slotId, fieldPath: ["entities", index, field], container };
  };
  return (
    <>
      <RoomyLabel
        {...{ type, maxLines, width }}
        text={label}
        x={left + inset}
        y={top + y}
        bottom={top + bottom}
        card="surface"
        fit={getFit("label")}
      />
      <SpineLiteral
        value={id}
        x={left + inset}
        y={top + idY}
        room={besideValue}
        color={ink}
        fit={getFit("id")}
      />
    </>
  );
}
