import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { WorkCutLines } from "./WorkCutLines";
import { WORK_SLAB_BRACKET_TOP_Y } from "./WorkSlabGeometry.constants";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";
import type { Input } from "./WorkDecomposition.schema";
import type { ReactNode } from "react";

type ParentProps = GraphicProps & {
  input: Input;
};

type Props = {
  frame: Readonly<ParentProps>["frame"];
  input: Readonly<ParentProps>["input"];
  accent: Readonly<ParentProps>["accent"];
  separation: number;
  pieces: ReturnType<typeof getWorkPartitionFromInput>;
};

const SETTLED_PARENT_Y = 120;

/** Renders the work cut lines and parent label in authored paint order. */
export function WorkCutLinesAndParentLabel(
  options: Readonly<Props>,
): ReactNode {
  const parentY = Motion.mix({
    t: options.separation,
    from: 340,
    to: SETTLED_PARENT_Y,
  });
  // The title carries its settled region above the bracket as it rises.
  // Its 540-unit wrap budget applies over the 500-unit slab as well.
  const parentBounds = {
    ...STOCK_TEXT_CANVAS,
    y: parentY - SETTLED_PARENT_Y,
    // The bracket uses the default one-unit stroke.
    height: WORK_SLAB_BRACKET_TOP_Y - 0.5,
  };
  return (
    <>
      <WorkCutLines
        frame={options.frame}
        pieces={options.pieces}
        layout={options.input.partitionLayout}
        accent={options.accent}
      />
      <FitText
        text={options.input.parentLabel}
        fit={{
          slotId: "parentLabel",
          fieldPath: ["parentLabel"],
          bounds: parentBounds,
        }}
        x={340}
        y={parentY}
        width={540}
        fontSize={20}
        maxLines={2}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
