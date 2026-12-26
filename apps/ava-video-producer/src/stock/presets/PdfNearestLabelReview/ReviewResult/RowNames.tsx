import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { PanelLabel } from "./PanelLabel";
import { getRowCenter, NAMES } from "./panelRows.constants";
import type { ReactNode } from "react";

/** The names of the three rows, as the approved study words them. */
const ROW_NAMES = [
  "Reviewed assignment",
  "Source figure",
  "Source coordinates",
];

/** What the three values are. */
export function RowNames(): ReactNode {
  const { fontSize } = useRoomyType({
    step: "xs",
    rooms: ROW_NAMES.map((text) => {
      return { ...NAMES, text, maxLines: 1, y: 5, bottom: 20 };
    }),
  });
  return ROW_NAMES.map((text, index) => {
    return (
      <PanelLabel
        key={text}
        {...{ ...NAMES, text, fontSize }}
        center={getRowCenter(index)}
        fit={{ slotId: `extraction.row.${index}`, fieldPath: ["figure"] }}
      />
    );
  });
}
