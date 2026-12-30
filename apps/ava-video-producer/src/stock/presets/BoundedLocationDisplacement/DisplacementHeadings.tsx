import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { MAP_FRAME, ROWS } from "./displacementPlaces.constants";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type Props = Pick<Input, "copy" | "labels">;

const { localX, displayX } = MAP_FRAME;
const CONTEXT = { width: 880, maxLines: 2, y: 32, bottom: 56 } as const;
/** What a side is called, and under it what it holds. */
const NAME = { width: 420, maxLines: 2, y: 72, bottom: 96 } as const;
const CONTENT = { width: 420, maxLines: 3, y: 112, bottom: 146 } as const;
/** Over the distances in the local list. */
const BOUND = {
  x: localX + ROWS.detailX,
  width: ROWS.detailWidth,
  maxLines: 3,
  y: 432,
  bottom: 460,
} as const;

/** What the graphic is about, and what stands on each of its sides. */
export function DisplacementHeadings({
  copy,
  labels,
}: Readonly<Props>): ReactNode {
  const context = { ...CONTEXT, text: copy.context };
  const contextType = useRoomyType({ step: "md", rooms: [context] });
  const sides = [
    { ...NAME, x: localX, text: labels.source, path: ["labels", "source"] },
    { ...NAME, x: displayX, text: labels.display, path: ["labels", "display"] },
    { ...CONTENT, x: localX, text: copy.before, path: ["copy", "before"] },
    { ...CONTENT, x: displayX, text: copy.after, path: ["copy", "after"] },
    { ...BOUND, text: labels.bound, path: ["labels", "bound"] },
  ];
  const type = useRoomyType({ step: "3xs", rooms: sides });
  return (
    <g>
      <RoomyLabel
        {...{ ...context, type: contextType, x: localX }}
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
      />
      {sides.map(({ path, ...side }) => {
        const slotId = path.join(".");
        const fit = { slotId, fieldPath: path };
        return <RoomyLabel key={slotId} {...{ ...side, type, fit }} />;
      })}
    </g>
  );
}
