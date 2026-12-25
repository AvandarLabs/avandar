import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = { text: string; type: RoomyType; x: number };

const LABEL = { y: 336, width: 162, maxLines: 5, bottom: 384 };
/** The dot that ties the label to what travels, and the room it takes. */
const DOT = { radius: 4, room: 14 };

/** The name of what travels along the strip, after a dot of its color. */
export function TravelerLabel({ text, type, x }: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <circle
        cx={x + DOT.radius}
        cy={LABEL.y - DOT.radius}
        r={DOT.radius}
        fill={color.highlight}
      />
      <RoomyLabel
        {...{ ...LABEL, text, type }}
        x={x + DOT.room}
        fit={{ slotId: "copy.traversal", fieldPath: ["copy", "traversal"] }}
      />
    </>
  );
}
