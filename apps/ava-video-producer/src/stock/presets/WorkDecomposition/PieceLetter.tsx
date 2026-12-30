import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import type { ReactNode } from "react";

type Props = {
  letter: string;
  /** The item it stands for, to name what fails. */
  index: number;
  x: number;
  y: number;
  /** All the room there is from side to side. */
  width: number;
};

const TYPE = { fontSize: 12, maxLines: 1, anchor: "middle" } as const;
const LARGEST_WIDTH = 24;

/** The letter that leads from a piece to its name in the list. */
export function PieceLetter({
  letter,
  index,
  x,
  y,
  width,
}: Readonly<Props>): ReactNode {
  return (
    <LabelInRoom
      fit={{
        slotId: `workItems.${index}.letter`,
        fieldPath: ["workItems", index, "label"],
      }}
      text={letter}
      {...{ x, y }}
      bottom={y}
      width={Math.min(width, LARGEST_WIDTH)}
      {...TYPE}
    />
  );
}
