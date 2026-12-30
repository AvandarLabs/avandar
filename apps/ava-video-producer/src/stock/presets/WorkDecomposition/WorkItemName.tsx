import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { WorkItemLetters } from "./WorkItemLetters";
import type { WorkName } from "./getWorkNames";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { ReactNode } from "react";

type Props = {
  piece: ReturnType<typeof getWorkPartitionFromInput>[number];
  index: number;
  name: WorkName;
  color: string;
  showValue: boolean;
  opacity: number;
};

const VALUE = { width: 34, fontSize: 16, maxLines: 1 } as const;

/** An item's name and value in its piece, or in the list by its letter. */
export function WorkItemName({
  piece,
  index,
  name: { room, value, letter, rowY },
  color,
  showValue,
  opacity,
}: Readonly<Props>): ReactNode {
  if (opacity === 0) {
    return undefined;
  }
  return (
    <g opacity={opacity}>
      {letter === undefined || rowY === undefined ? undefined : (
        <WorkItemLetters {...{ piece, index, letter, rowY, color }} />
      )}
      <LabelInRoom text={piece.label} {...room} />
      {showValue ? (
        <LabelInRoom
          fit={{
            slotId: `workItems.${index}.effort`,
            fieldPath: ["workItems", index, "effort"],
          }}
          text={String(piece.effort)}
          {...value}
          bottom={value.y}
          {...VALUE}
          color={color}
        />
      ) : undefined}
    </g>
  );
}
