import { Motion } from "../../../motion";
import { FitText } from "../../primitives/FitText/FitText";
import { WorkCutLines } from "./WorkCutLines";
import {
  WORK_SLAB,
  WORK_SLAB_BRACKET_TOP_Y,
} from "./WorkSlabGeometry.constants";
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
/** The title's wrap width: the slab's width less its side inset each side. */
const PARENT_WRAP_WIDTH = WORK_SLAB.width - 2 * WORK_SLAB.titleSideInset;
/** The title's centre, which is the slab's centre. */
const PARENT_CENTER_X = WORK_SLAB.x + WORK_SLAB.width / 2;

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
  // Its width is held to the slab's inner edges at every pose, which also
  // keeps it inside the bracket once it has risen.
  const parentBounds = {
    x: WORK_SLAB.x + WORK_SLAB.halfStroke,
    y: parentY - SETTLED_PARENT_Y,
    width: WORK_SLAB.width - 2 * WORK_SLAB.halfStroke,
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
        x={PARENT_CENTER_X}
        y={parentY}
        width={PARENT_WRAP_WIDTH}
        fontSize={20}
        maxLines={2}
        anchor="middle"
        breakLongWords
        normalizeWhitespace
      />
    </>
  );
}
