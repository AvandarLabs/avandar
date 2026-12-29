import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import type { ReactNode } from "react";

const BYLINE = { y: 390, bottom: 444, width: 180, maxLines: 3 };

/** The maker's name under the chosen work, where no tab says it. */
export function MakerByline({
  name,
  index,
  x,
}: Readonly<{ name: string; index: number; x: number }>): ReactNode {
  const room = { ...BYLINE, text: name };
  const type = useRoomyType({ step: "xs", rooms: [room] });
  return (
    <g data-authorship-byline="true">
      <RoomyLabel
        {...room}
        x={x}
        type={type}
        fit={{
          slotId: `contributions.${index}.authorship`,
          fieldPath: ["people", "contributor"],
        }}
      />
    </g>
  );
}
