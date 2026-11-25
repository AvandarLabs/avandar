import { SketchedShape } from "../../../primitives/SketchedShape";
import { WorkDecompositionCheckedLabel } from "../WorkDecompositionCheckedLabel";
import { useWorkPiecePresentation } from "./useWorkPiecePresentation";
import { WorkPieceBody } from "./WorkPieceBody";
import { WorkPieceEffort } from "./WorkPieceEffort";
import type { getWorkPartitionFromInput } from "../getWorkPartitionFromInput";
import type { ReactNode } from "react";

type Props = {
  piece: ReturnType<typeof getWorkPartitionFromInput>[number];
  index: number;
  frame: number;
  accent: string;
  parentLabel: string;
  showEffortValues: boolean;
};
/** Preserve piece area while separating cuts and attaching external labels. */
export function WorkPiece(props: Readonly<Props>): ReactNode {
  const presentation = useWorkPiecePresentation(props);

  return (
    <g>
      <WorkPieceBody {...presentation} />
      <g opacity={presentation.separation}>
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${presentation.x + props.piece.width / 2} ${presentation.y + props.piece.height / 2} L624 ${presentation.labelY - 5} H646`,
          }}
          profile={presentation.tokens.sketch.shape}
          fill="none"
          stroke={presentation.color}
          strokeOpacity={presentation.atomic.opacity["45"]}
        />
        <circle
          cx={presentation.x + props.piece.width / 2}
          cy={presentation.y + props.piece.height / 2}
          r={3}
          fill={presentation.color}
        />
        <WorkDecompositionCheckedLabel
          slotId={`workItems.${props.index}.label`}
        />
        <WorkPieceEffort {...presentation} />
      </g>
    </g>
  );
}
