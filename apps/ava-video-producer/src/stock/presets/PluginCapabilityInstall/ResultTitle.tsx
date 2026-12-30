import { PlacedLabel } from "../../primitives/RoomyLabel/PlacedLabel";
import { useFittingType } from "../../primitives/RoomyLabel/useFittingType";
import { TOOL_COLUMN } from "./installPlaces";
import type { ReactNode } from "react";

/** The title of the counts, on the bottom of its room right over them. */
export function ResultTitle({ text }: Readonly<{ text: string }>): ReactNode {
  const room = {
    text,
    width: TOOL_COLUMN.width,
    maxLines: 3,
    y: 378,
    bottom: 412,
  };
  const type = useFittingType({ step: "xs", rooms: [room] });
  return (
    <PlacedLabel
      {...{ ...room, type }}
      x={TOOL_COLUMN.x}
      fit={{ slotId: "copy.result", fieldPath: ["copy", "result"] }}
    />
  );
}
