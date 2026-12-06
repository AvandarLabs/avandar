import { Motion } from "../../../motion";
import { WorkCutLines } from "./WorkCutLines";
import { WorkDecompositionCheckedLabel } from "./WorkDecompositionCheckedLabel";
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

/** Renders the work cut lines and parent label in authored paint order. */
export function WorkCutLinesAndParentLabel(
  options: Readonly<Props>,
): ReactNode {
  return (
    <>
      <WorkCutLines
        frame={options.frame}
        pieces={options.pieces}
        layout={options.input.partitionLayout}
        accent={options.accent}
      />
      <WorkDecompositionCheckedLabel
        slotId="parentLabel"
        liveY={Motion.mix({
          t: options.separation,
          from: 340,
          to: 120,
        })}
      />
    </>
  );
}
