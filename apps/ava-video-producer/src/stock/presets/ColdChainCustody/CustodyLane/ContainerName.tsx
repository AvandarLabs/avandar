import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import type { RowPlace } from "../getCustodyLayoutFromInput";
import type { ReactNode } from "react";

type Props = { text: string; index: number; room: RowPlace["label"] };

/** How far a single line may move down, level with its container's ID. */
const MOST_DROP = 6;

/**
 * A container's name at the start of its row. One line stands level with the
 * container. More lines start higher, and all of them stay in the row.
 */
export function ContainerName({
  text,
  index,
  room,
}: Readonly<Props>): ReactNode {
  const fitted = useLabelInRoom({
    ...room,
    text,
    fontSize: 12,
    maxLines: 3,
    fit: {
      slotId: `crates.${index}.label`,
      fieldPath: ["crates", index, "label"],
    },
  });
  const rise = fitted ? getLastBaselineRise(fitted) : 0;
  const y = room.y + Math.max(0, MOST_DROP - rise / 2);
  return <PaintedFitText fitted={fitted} position={{ x: room.x, y }} />;
}
