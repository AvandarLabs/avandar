import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { LOCK_GRID } from "./lockLayout.constants";
import { LockOriginalOrder } from "./LockOriginalOrder";
import { LockRequestTile } from "./LockRequestTile";
import { LOCK_ROOMS } from "./useLockLabelTypes";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  index: number;
  types: Record<keyof typeof LOCK_ROOMS, RoomyType>;
  accent: string;
};

/** An operation with its name, its two requests and their first order. */
export function LockOperation({
  input,
  frame,
  index,
  types,
  accent,
}: Readonly<Props>): ReactNode {
  const operation = input.operations[index];
  const top = LOCK_GRID.top + index * LOCK_GRID.row;
  const room = LOCK_ROOMS.operation;
  return (
    <g data-operation={operation.id}>
      <RoomyLabel
        {...room}
        text={operation.label}
        x={LOCK_GRID.names}
        y={top + room.y}
        bottom={top + room.bottom}
        type={types.operation}
        fit={{
          slotId: `operations.${index}.label`,
          fieldPath: ["operations", index, "label"],
        }}
      />
      {operation.requestedIds.map((resourceId, requestIndex) => {
        return (
          <LockRequestTile
            key={resourceId}
            {...{ input, frame, requestIndex, accent }}
            operationIndex={index}
            type={types.tile}
          />
        );
      })}
      {input.showOriginalOrder ? (
        <LockOriginalOrder {...{ operation, index }} />
      ) : undefined}
    </g>
  );
}
