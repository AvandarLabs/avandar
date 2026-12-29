import { SelectionCriterion } from "./SelectionCriterion/SelectionCriterion";
import { SelectionOption } from "./SelectionOption/SelectionOption";
import { useSelectionMoves } from "./useSelectionMoves";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RejectAndReplace.schema";
import type { ReactNode } from "react";

/** Frame-controlled replacement of one authored selection. */
export type Props = GraphicProps & { input: Input };

/** A rejected proposal leaves a central slot for its authored replacement. */
export function RejectAndReplace({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const { original, replacement } = useSelectionMoves(frame);
  const shared = { frame, input, accent };
  return (
    <g>
      <SelectionCriterion {...shared} />
      <SelectionOption {...shared} pose={original} isReplacement={false} />
      <SelectionOption {...shared} pose={replacement} isReplacement />
    </g>
  );
}
