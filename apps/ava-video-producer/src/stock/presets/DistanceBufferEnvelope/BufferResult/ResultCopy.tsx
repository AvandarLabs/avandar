import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { COPY_RADIUS } from "../bufferLayout.constants";
import { getNameRoom } from "../getNameRoom";
import { MarkKey } from "../MarkKey";
import { NAME_WIDTHS } from "../useBufferType";
import type { RoomyType } from "../../../primitives/RoomyLabel/roomyLabelHelpers";
import type { BufferCopy } from "../useBufferCopies/useBufferCopies";
import type { BufferInks } from "../useBufferInks";
import type { ReactNode } from "react";

type Props = { copy: BufferCopy; inks: BufferInks; type: RoomyType };

/** Left edge of the names in the result. */
const NAME_X = 720;

/**
 * A copy of a point inside. It carries its number all the way and gets its
 * name where it lands. The point itself stays in the plot.
 */
export function ResultCopy({
  copy: { place, rank, point, hasLanded },
  inks: { inside, onInside },
  type,
}: Readonly<Props>): ReactNode {
  const { location, index } = place;
  return (
    <g>
      <circle
        data-ledger-token={location.id}
        data-included-id={hasLanded ? location.id : undefined}
        cx={point.x}
        cy={point.y}
        r={COPY_RADIUS}
        fill={inside}
      />
      <MarkKey
        {...{ point, index }}
        part="token"
        ink={onInside}
        fill={inside}
      />
      {hasLanded ? (
        <RoomyLabel
          {...getNameRoom({ row: rank, width: NAME_WIDTHS.result })}
          {...{ type, text: location.label, x: NAME_X }}
          fit={{
            slotId: `locations.${index}.result`,
            fieldPath: ["locations", index, "label"],
          }}
        />
      ) : undefined}
    </g>
  );
}
