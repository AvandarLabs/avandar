import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { useCardInk } from "../../../primitives/RoomyLabel/useCardInk";
import { getBlockBox } from "../blockBoxHelpers";
import { BLOCK, MOST_LINES } from "../boundaryLayout.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ProtectedWorkBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  index: number;
  numBlocks: number;
  text: string;
  /** What the block is for, where the text says that. */
  kind?: Input["slots"][number]["kind"];
  row: { y: number; bottom: number };
  fontSize: FitTextSize;
};

/** The name of a block, or what it is for. */
export function BlockCaption({
  index,
  numBlocks,
  text,
  kind,
  row,
  fontSize,
}: Readonly<Props>): ReactNode {
  const color = useCardInk("surface");
  const { x, y, width, height } = getBlockBox({ index, numBlocks });
  return (
    <LabelInRoom
      {...{ ...row, text, color, fontSize }}
      x={x + BLOCK.margin}
      width={width - 2 * BLOCK.margin}
      maxLines={MOST_LINES}
      fit={{
        slotId: `slots.${index}.${kind ? "kind" : "label"}`,
        fieldPath: kind ? ["labels", kind] : ["slots", index, "label"],
        bounds: {
          x: x + 0.5,
          y: y + 0.5,
          width: width - 1,
          height: height - 1,
        },
      }}
    />
  );
}
